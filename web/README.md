# Website (`web/`)

The Atomc Chickens site: React 18, TypeScript, Vite, Tailwind, shadcn/ui, TanStack Query, react-router. Standalone: it builds with nothing but this folder.

```sh
npm ci
npm run dev          # http://localhost:8080
npm run typecheck
npm run build        # static site in dist/
npm run lint         # informational: has known pre-existing errors
```

## Talking to the API

The site calls `/api/*` and `/uploads/*` on **its own origin**. The API's login cookie is `SameSite=Strict` and it rejects writes from other origins, so the site must not call it cross-origin.

- **Development:** the Vite dev server proxies both paths to `API_URL` (default `http://localhost:3000`). Start the API from `../server` (`npm run dev`).
- **Docker / production:** nginx proxies both paths to `API_UPSTREAM`.

## Docker image

```sh
docker build -t atomcchickens-web .
docker run -p 3000:80 -e API_UPSTREAM=http://my-api-host:3000 atomcchickens-web
```

| Variable | Default | Meaning |
|---|---|---|
| `API_UPSTREAM` | `http://api:3000` | Base URL of the API, as seen from this container. No trailing slash or path |
| `MAX_UPLOAD_MB` | `16` | Largest request body nginx accepts. Keep it above the API's `MAX_UPLOAD_MB` |

The container listens on port **80**, serves the SPA with a fallback to `index.html`, caches `/assets/` for a year, and answers `GET /healthz`. It starts even when the API isn't reachable (`/api` returns 502 until it is). Behind a TLS-terminating proxy, forward `X-Forwarded-Proto`/`Host`.

`vercel.json` (SPA rewrite) is kept for the old Vercel deployment; delete it once DNS has moved.

Check the image with `scripts/smoke-test.sh <image>`.
