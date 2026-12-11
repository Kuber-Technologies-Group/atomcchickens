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

Where the site finds the API is set by **`VITE_API_URL`**, which is built into the site:

| File | Used by |
|---|---|
| `.env.production` (committed) | `npm run build` and `docker build`: the live site |
| `.env` (yours, not committed; see `.env.example`) | `npm run dev` |

- **`VITE_API_URL` set**, e.g. `https://api.atomcchickens.co.zw`: the browser calls the API there directly. The API must list the site in `CORS_ORIGINS` (see the README of the separate `api.atomcchickens` project). Changing it needs a rebuild.
- **`VITE_API_URL` empty:** the site calls `/api` and `/uploads` on its own domain. In development Vite forwards them to `API_URL` (default `http://localhost:3000`); in the Docker image nginx forwards them to `API_UPSTREAM`.

`docker build --build-arg VITE_API_URL=https://… .` overrides `.env.production` for one build.

Images the API stores are saved as `/uploads/…` paths and turned into full URLs on the API's domain when shown (`assetUrl` in `src/lib/api.ts`).

## Docker image

```sh
docker build -t atomcchickens-web .
docker run -p 3000:80 -e API_UPSTREAM=http://my-api-host:3000 atomcchickens-web
```

| Variable | Default | Meaning |
|---|---|---|
| `API_UPSTREAM` | `http://api:3000` | Base URL of the API, as seen from this container. No trailing slash or path. Only used when the site was built with an empty `VITE_API_URL` |
| `MAX_UPLOAD_MB` | `16` | Largest request body nginx accepts. Keep it above the API's `MAX_UPLOAD_MB` |

The container listens on port **80**, serves the SPA with a fallback to `index.html`, caches `/assets/` for a year, and answers `GET /healthz`. It starts even when the API isn't reachable (`/api` returns 502 until it is). Behind a TLS-terminating proxy, forward `X-Forwarded-Proto`/`Host`.

`vercel.json` (SPA rewrite) is kept for the old Vercel deployment; delete it once DNS has moved.

Check the image with `scripts/smoke-test.sh <image>`.
