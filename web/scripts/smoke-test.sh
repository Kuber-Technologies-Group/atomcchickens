#!/usr/bin/env bash
# Starts the website image on its own and checks what it can do without an API behind it.
#   web/scripts/smoke-test.sh <image>      e.g. web/scripts/smoke-test.sh atomcchickens-web:ci
# The API-through-the-proxy path is covered by scripts/smoke-stack.sh at the repo root.
set -euo pipefail

IMAGE="${1:?usage: smoke-test.sh <image>}"
NAME="atomc-web-smoke-$$"
PORT="${SMOKE_PORT:-3098}"
BASE="http://localhost:${PORT}"

cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  docker logs "$NAME" 2>&1 | tail -30 >&2 || true
  exit 1
}

# API_UPSTREAM points nowhere on purpose: the site must still start and serve itself.
docker run -d --name "$NAME" -p "$PORT:80" -e API_UPSTREAM=http://api.invalid:3000 "$IMAGE" >/dev/null

echo "Waiting for $IMAGE…"
for _ in $(seq 1 20); do
  curl -fsS "$BASE/healthz" >/dev/null 2>&1 && break
  sleep 1
done
curl -fsS "$BASE/healthz" | grep -q '^ok' || fail "health check"
echo "ok  health"

curl -fsS "$BASE/" | grep -qi '<div id="root">' || fail "home page"
curl -fsS "$BASE/gallery" | grep -qi '<div id="root">' || fail "SPA fallback for /gallery"
curl -fsS "$BASE/blog/some-post" | grep -qi '<div id="root">' || fail "SPA fallback for /blog/some-post"
echo "ok  site and client-side routes served"

ASSET="$(curl -fsS "$BASE/" | grep -o '/assets/[^"]*\.js' | head -1)"
[ -n "$ASSET" ] || fail "no built JS asset referenced by index.html"
curl -fsSI "$BASE$ASSET" | grep -qi 'cache-control:.*immutable' || fail "assets should be cached immutably"
echo "ok  assets cached"

CODE="$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/health")"
[ "$CODE" = "502" ] || fail "/api with no API should answer 502, got $CODE"
echo "ok  /api is proxied (502 while no API is running)"

echo "Smoke test passed for $IMAGE"
