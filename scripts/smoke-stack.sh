#!/usr/bin/env bash
# Starts the website (this repo's docker compose) and the API (a separate project) the way they run
# in production: two separate containers on a shared Docker network, with nginx in the web container
# forwarding /api and /uploads to the API. Then checks it end to end through the web container, the
# way a browser reaches it. Everything is removed on exit.
#   scripts/smoke-stack.sh
# The API image is built from ../api.atomcchickens (API_BUILD_CONTEXT) when that folder exists;
# otherwise API_IMAGE is pulled. Per-image checks live in web/scripts/smoke-test.sh and in the API
# project's scripts/smoke-test.sh.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash on Windows: don't rewrite paths

cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME="atomc-stack-$$"
export ATOMC_NETWORK="atomc-stack-$$"
export WEB_IMAGE="atomcchickens-web:stack"
export HOST_PORT="${SMOKE_PORT:-3097}"
API_DIR="${API_BUILD_CONTEXT:-../api.atomcchickens}"
API_IMAGE="${API_IMAGE:-ghcr.io/kuber-technologies-group/atomcchickens-api:latest}"
API_NAME="atomc-stack-api-$$"
ADMIN_EMAIL="smoke@atomc.test" ADMIN_PASSWORD="smoke-test-password-1"
BASE="http://localhost:${HOST_PORT}"
TMPD="$(mktemp -d ./.smoke-XXXXXX)"
HEADERS="$TMPD/headers.txt"
IMG="$TMPD/pixel.png"

cleanup() {
  docker rm -f "$API_NAME" >/dev/null 2>&1 || true
  docker compose down >/dev/null 2>&1 || true
  docker volume rm "$API_NAME-data" >/dev/null 2>&1 || true
  docker network rm "$ATOMC_NETWORK" >/dev/null 2>&1 || true
  rm -rf "$TMPD"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  docker logs --tail 30 "$API_NAME" >&2 || true
  docker compose logs --tail 30 >&2 || true
  exit 1
}

if [ -d "$API_DIR" ]; then
  API_IMAGE="atomcchickens-api:stack"
  docker build -t "$API_IMAGE" "$API_DIR"
else
  echo "No API folder at $API_DIR: pulling $API_IMAGE"
  docker pull "$API_IMAGE"
fi

# The website, from this repo's own compose file. It creates the shared network and starts
# without the API behind it.
docker compose up --build -d

# The API, started on its own, the way its own compose file does (same network alias and settings),
# joining the network the web project created.
docker run -d --name "$API_NAME" --network "$ATOMC_NETWORK" --network-alias api \
  -v "$API_NAME-data:/data" -e TRUST_PROXY=true \
  -e ADMIN_EMAIL="$ADMIN_EMAIL" -e ADMIN_NAME="Smoke" -e ADMIN_PASSWORD="$ADMIN_PASSWORD" \
  "$API_IMAGE" >/dev/null

echo "Waiting for the stack…"
for _ in $(seq 1 40); do
  curl -fsS "$BASE/api/health" 2>/dev/null | grep -q '"ok":true' && break
  sleep 2
done
curl -fsS "$BASE/api/health" | grep -q '"ok":true' || fail "API health through the web proxy"
echo "ok  /api/health through web"

curl -fsS "$BASE/gallery" | grep -qi '<div id="root">' || fail "SPA route /gallery"
echo "ok  site served by web"

curl -fsS "$BASE/api/blog" | grep -q '"total":3' || fail "legacy posts imported"
echo "ok  legacy posts imported"

# The Origin must match the Host the browser used. COOKIE_SECURE=true, so read the cookie from Set-Cookie.
ORIGIN=(-H "Origin: $BASE")
curl -fsS -D "$HEADERS" "${ORIGIN[@]}" -H "Content-Type: application/json" \
  -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" "$BASE/api/auth/login" | grep -q '"admin"' || fail "admin login through the proxy"
COOKIE_LINE="$(grep -i '^set-cookie: atomc_session=' "$HEADERS" || true)"
[ -n "$COOKIE_LINE" ] || fail "no session cookie in login response"
TOKEN="$(echo "$COOKIE_LINE" | cut -d';' -f1 | cut -d'=' -f2- | tr -d '[:space:]')"
echo "ok  admin login through the proxy (same-origin check passes)"

printf '\211PNG\r\n\032\n\000\000\000\rIHDR\000\000\000\001\000\000\000\001\010\002\000\000\000\220wS\336\000\000\000\014IDATx\234c\370\317\300\000\000\003\001\001\000\311\376\222\357\000\000\000\000IEND\256B`\202' > "$IMG"
RESP="$(curl -fsS "${ORIGIN[@]}" -H "Cookie: atomc_session=$TOKEN" -F category=Farm -F "file=@$IMG;type=image/png" "$BASE/api/gallery")" \
  || fail "photo upload through the proxy"
echo "$RESP" | grep -q '"photo"' || fail "photo upload response"
echo "ok  photo upload through the proxy"

# The processed image must come back through /uploads.
KEY_URL="$(echo "$RESP" | grep -o '/uploads/[^"]*' | head -1)"
[ -n "$KEY_URL" ] || fail "no /uploads URL in the photo response"
curl -fsS -o "$TMPD/served.img" "$BASE$KEY_URL" || fail "uploaded image not served through /uploads"
echo "ok  uploaded image served"

echo "Stack smoke test passed"
