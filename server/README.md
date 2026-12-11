# API (`server/`)

Fastify 5 on Node 24, with SQLite (`node:sqlite`) and `sharp` for images. It provides `/api/*` (auth, blog, gallery, uploads) and `/uploads/*` (processed images). Standalone: it builds and runs with nothing but this folder, and the image holds no website.

```sh
npm ci
npm run dev           # http://localhost:3000, data in ./data
npm test              # API tests (node --test)
npm run build         # type-check: Node runs the TypeScript directly, so there is nothing to compile
npm run create-admin -- you@example.com "Your Name"
```

Requires Node 24+. Settings are read from the environment only (no `.env` loading); see [`.env.example`](.env.example).

## Docker image

```sh
docker build -t atomcchickens-api .
docker run -p 3000:3000 -v atomc-data:/data \
  -e ADMIN_EMAIL=you@example.com -e ADMIN_NAME="Your Name" -e ADMIN_PASSWORD='a-long-password' \
  atomcchickens-api
```

- Port **3000**; `GET /api/health` returns `{"ok":true}`.
- Mount a persistent volume at **`/data`** (database and photos). Run **one instance only** (SQLite).
- Set `TRUST_PROXY=true` behind a reverse proxy. Login cookies are Secure, so users must reach it over HTTPS (or set `COOKIE_SECURE=false` for local http testing).
- The container starts as root only to fix `/data` ownership, then runs as `node`.

Browsers must reach the API on the same origin as the site (cookies are `SameSite=Strict`, writes from other origins get 403). Put the web image, or any reverse proxy that serves the site and forwards `/api` and `/uploads`, in front of it.

Optionally the server can also serve a built site: set `STATIC_DIR` to a Vite `dist/` folder. The image doesn't use this.

Check the image with `scripts/smoke-test.sh <image>`.
