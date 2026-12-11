# API (`server/`)

Fastify 5 on Node 24, with SQLite (`node:sqlite`) and `sharp` for images. It provides `/api/*` (auth, blog, gallery, uploads) and `/uploads/*` (processed images). Standalone: it builds and runs with nothing but this folder, and the image holds no website.

```sh
npm ci
npm run dev           # http://localhost:3000 from src/, reloads on change; data in ./data
npm test              # API tests (node --test)
npm run typecheck     # src/ and test/
npm run build         # compiles src/ to dist/
npm start             # runs dist/ (build first)
npm run create-admin -- you@example.com "Your Name"       # from dist/ (build first)
npm run create-admin:dev -- you@example.com "Your Name"   # same, straight from src/
```

To run it on a server without Docker: `npm ci`, `npm run build`, then `npm prune --omit=dev` and `npm start`. Keep `dist/`, `migrations/`, `seed/`, `node_modules/` and `package.json`; `src/` isn't needed at run time.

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

### Where the site is

By default the API only accepts browser writes from its own domain, so put the web image (or any proxy that serves the site and forwards `/api` and `/uploads`) in front of it.

When the site is on another domain and calls the API directly (the site's `VITE_API_URL`), list the site:

| Variable | Example | Meaning |
|---|---|---|
| `CORS_ORIGINS` | `https://www.atomcchickens.co.zw,https://atomcchickens.co.zw` | Exact origins allowed to call the API with the login cookie. Writes from any other origin still get 403 |
| `COOKIE_SAMESITE` | `strict` (default) | Keep `strict` when site and API share a domain (`www.atomcchickens.co.zw` and `api.atomcchickens.co.zw`). Use `none` only when they are on unrelated domains; it needs HTTPS, and browsers that block third-party cookies may still refuse it |

With `CORS_ORIGINS` set, `/uploads` images are also allowed to show on those sites.

Optionally the server can also serve a built site: set `STATIC_DIR` to a Vite `dist/` folder. The image doesn't use this.

Check the image with `scripts/smoke-test.sh <image>`.
