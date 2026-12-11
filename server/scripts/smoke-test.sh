#!/usr/bin/env bash
# Starts a built image the way a hosting portal would and checks the essentials.
#   server/scripts/smoke-test.sh <image>   e.g. server/scripts/smoke-test.sh atomcchickens-api:ci
# Uses a throwaway container and volume, removed on exit.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash on Windows: don't rewrite /data

IMAGE="${1:?usage: smoke-test.sh <image>}"
NAME="atomc-smoke-$$"
PORT="${SMOKE_PORT:-3099}"
BASE="http://localhost:${PORT}"
PASSWORD="smoke-test-password-1"
# Temp files live in a relative folder so both Linux and Windows (Git Bash + curl.exe) can open them.
TMPD="$(mktemp -d ./.smoke-XXXXXX)"
HEADERS="$TMPD/headers.txt"
IMG="$TMPD/pixel.png"

cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  docker volume rm "$NAME-data" >/dev/null 2>&1 || true
  rm -rf "$TMPD"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  docker logs "$NAME" 2>&1 | tail -30 >&2 || true
  exit 1
}

# Simulate a host that mounts the volume owned by root.
docker volume create "$NAME-data" >/dev/null
docker run --rm -v "$NAME-data:/data" alpine chown 0:0 /data

docker run -d --name "$NAME" -p "$PORT:3000" -v "$NAME-data:/data" \
  -e TRUST_PROXY=true -e ADMIN_EMAIL=smoke@atomc.test -e ADMIN_NAME=Smoke -e ADMIN_PASSWORD="$PASSWORD" \
  "$IMAGE" >/dev/null

echo "Waiting for $IMAGE to become healthy…"
for _ in $(seq 1 30); do
  curl -fsS "$BASE/api/health" >/dev/null 2>&1 && break
  sleep 2
done
curl -fsS "$BASE/api/health" | grep -q '"ok":true' || fail "health check"
echo "ok  health"

# The API image holds no website: anything that isn't /api or /uploads is a JSON 404.
[ "$(curl -s -o "$TMPD/gallery.out" -w '%{http_code}' "$BASE/gallery")" = "404" ] || fail "API image should not serve the site"
echo "ok  API only (no site bundled)"

[ "$(docker exec "$NAME" sh -c 'stat -c %U /proc/1')" = "node" ] || fail "app should run as the node user"
echo "ok  runs as non-root"

curl -fsS "$BASE/api/blog" | grep -q '"total":3' || fail "legacy posts imported"
echo "ok  legacy posts imported"

# Requests as they arrive from an HTTPS proxy in front of the container.
PROXY=(-H "Origin: https://www.atomcchickens.co.zw" -H "X-Forwarded-Host: www.atomcchickens.co.zw" -H "X-Forwarded-Proto: https")
curl -fsS -D "$HEADERS" "${PROXY[@]}" -H "Content-Type: application/json" \
  -d "{\"email\":\"smoke@atomc.test\",\"password\":\"$PASSWORD\"}" "$BASE/api/auth/login" | grep -q '"admin"' || fail "admin login"

# The session cookie is Secure, so curl won't keep it from plain HTTP: read it from Set-Cookie.
COOKIE_LINE="$(grep -i '^set-cookie: atomc_session=' "$HEADERS" || true)"
[ -n "$COOKIE_LINE" ] || fail "no session cookie in login response"
echo "$COOKIE_LINE" | grep -qi 'secure' || fail "session cookie should be Secure"
TOKEN="$(echo "$COOKIE_LINE" | cut -d';' -f1 | cut -d'=' -f2- | tr -d '[:space:]')"
echo "ok  admin login (Secure cookie)"

# A tiny valid PNG (1x1), so the image pipeline runs without extra tools.
printf '\211PNG\r\n\032\n\000\000\000\rIHDR\000\000\000\001\000\000\000\001\010\002\000\000\000\220wS\336\000\000\000\014IDATx\234c\370\317\300\000\000\003\001\001\000\311\376\222\357\000\000\000\000IEND\256B`\202' > "$IMG"
curl -fsS "${PROXY[@]}" -H "Cookie: atomc_session=$TOKEN" -F category=Farm -F "file=@$IMG;type=image/png" \
  "$BASE/api/gallery" | grep -q '"photo"' || fail "photo upload"
echo "ok  photo upload"

echo "Smoke test passed for $IMAGE"
