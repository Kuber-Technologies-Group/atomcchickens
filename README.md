# Atomc Chickens

Website for Atomc Chickens, exotic poultry breeders in Bulawayo, Zimbabwe. Live at https://www.atomcchickens.co.zw.

One repository, two standalone pieces. Each has its own dependencies, lockfile, build, Docker image and README, and neither needs the other to build or test.

| Piece | Folder | What it is | Build | Image |
|---|---|---|---|---|
| **Website** | [`web/`](web/README.md) | React + Vite + Tailwind + shadcn/ui, served by nginx | `npm --prefix web run build` | `docker build ./web` |
| **API** | [`server/`](server/README.md) | Fastify + SQLite + sharp: blog, gallery, admin login | `npm --prefix server run build` (to `server/dist/`) | `docker build ./server` |

The website finds the API through `VITE_API_URL` in `web/.env.production` (live site) or `web/.env` (development). Set it to the API's public address to call the API directly; the API then lists the site in `CORS_ORIGINS`. Leave it empty and the site calls `/api` and `/uploads` on its own domain, which the web container (`API_UPSTREAM`) or Vite forwards to the API.

Full documentation is in [docs/](docs/README.md).

## Run both with Docker

```sh
# First start creates the admin from these, and imports the old blog posts once.
ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PASSWORD='a-long-password' docker compose up --build -d
```

Open http://localhost:3000 (set `HOST_PORT` to change it). Admins log in at `/admin/login`. Compose starts `web` (port 80 in the container) in front of `api` (not published) with a persistent volume for the database and photos.

Over plain `http://localhost` also set `COOKIE_SECURE=false`, since login cookies are Secure by default.

Deploying to Kuber: see [docs/DEPLOY_KUBER.md](docs/DEPLOY_KUBER.md).

## Develop locally

Requires Node 24+ for the API (the site needs Node 20+).

```sh
npm run install:all    # or: npm --prefix web ci && npm --prefix server ci
npm run dev:server     # API on http://localhost:3000 (data stored in server/data/)
npm run dev:web        # site on http://localhost:8080; /api and /uploads are proxied to :3000
```

Create a local admin with `npm --prefix server run create-admin:dev -- you@example.com "Your Name"`.

## Build, test, ship each piece

| | Website | API |
|---|---|---|
| Install | `npm --prefix web ci` | `npm --prefix server ci` |
| Check | `npm --prefix web run typecheck` | `npm --prefix server run build` |
| Test | n/a | `npm --prefix server test` |
| Build | `npm --prefix web run build` → `web/dist/` | none: Node runs the TypeScript directly |
| Docker | `docker build -t atomcchickens-web ./web` | `docker build -t atomcchickens-api ./server` |
| Smoke test | `web/scripts/smoke-test.sh atomcchickens-web` | `server/scripts/smoke-test.sh atomcchickens-api` |

`scripts/smoke-stack.sh` builds and checks both together through docker compose. The root `package.json` only holds shortcuts that call into the two folders (`npm run build`, `npm test`, `npm run docker:build`, …).

## CI/CD

GitHub Actions tests each piece separately, builds and smoke-tests both images, checks them together, and publishes `ghcr.io/kuber-technologies-group/atomcchickens-api` and `…-web` from `main` and `v*` tags. See [docs/CI_CD.md](docs/CI_CD.md).
