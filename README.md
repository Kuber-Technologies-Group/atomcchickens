# Atomc Chickens

Website for Atomc Chickens, exotic poultry breeders in Bulawayo, Zimbabwe. Live at https://www.atomcchickens.co.zw.

This repository is the **website**. The **API** is a separate project, `api.atomcchickens` (checked out next to this one, at `../api.atomcchickens`). Each has its own dependencies, lockfile, build, Docker image, CI and README, and neither needs the other to build or test.

| Piece | Folder | What it is | Build | Image |
|---|---|---|---|---|
| **Website** | [`web/`](web/README.md) | React + Vite + Tailwind + shadcn/ui, served by nginx | `npm --prefix web run build` | `docker build ./web` |
| **API** | separate repo `api.atomcchickens` | Fastify + SQLite + sharp: blog, gallery, admin login | `npm run build` there (to `dist/`) | `docker build .` there |

The website finds the API through `VITE_API_URL` in `web/.env.production` (live site) or `web/.env` (development). Set it to the API's public address to call the API directly; the API then lists the site in `CORS_ORIGINS`. Leave it empty and the site calls `/api` and `/uploads` on its own domain, which the web container (`API_UPSTREAM`) or Vite forwards to the API.

Full documentation is in [docs/](docs/README.md).

## Run both with Docker

```sh
# First start creates the admin from these, and imports the old blog posts once.
ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PASSWORD='a-long-password' docker compose up --build -d
```

Compose builds the API from `../api.atomcchickens` (override with `API_BUILD_CONTEXT`), or run `docker compose pull api` first to use the published image.

Open http://localhost:3000 (set `HOST_PORT` to change it). Admins log in at `/admin/login`. Compose starts `web` (port 80 in the container) in front of `api` (not published) with a persistent volume for the database and photos.

Over plain `http://localhost` also set `COOKIE_SECURE=false`, since login cookies are Secure by default.

Deploying to Kuber: see [docs/DEPLOY_KUBER.md](docs/DEPLOY_KUBER.md).

## Develop locally

Requires Node 24+ for the API (the site needs Node 20+).

```sh
npm run install:all    # or: npm --prefix web ci && npm --prefix ../api.atomcchickens ci
npm run dev:api        # API on http://localhost:3000 (data stored in ../api.atomcchickens/data/)
npm run dev:web        # site on http://localhost:8080; /api and /uploads are proxied to :3000
```

Create a local admin with `npm --prefix ../api.atomcchickens run create-admin:dev -- you@example.com "Your Name"`.

## Build, test, ship the website

| | Website |
|---|---|
| Install | `npm --prefix web ci` |
| Check | `npm --prefix web run typecheck` |
| Build | `npm --prefix web run build` → `web/dist/` |
| Docker | `docker build -t atomcchickens-web ./web` |
| Smoke test | `web/scripts/smoke-test.sh atomcchickens-web` |

The API's equivalents are in its own README (`npm ci`, `npm test`, `npm run build`, `docker build -t atomcchickens-api .`).

`scripts/smoke-stack.sh` checks the site and API together through docker compose. The root `package.json` only holds shortcuts that call into `web/` and `../api.atomcchickens` (`npm run build`, `npm run dev:api`, `npm run docker:build`, …).

## CI/CD

GitHub Actions here builds and smoke-tests the site, checks it against the published API image, and publishes `ghcr.io/kuber-technologies-group/atomcchickens-web` from `main` and `v*` tags. The API repo has its own workflow that publishes `…/atomcchickens-api`. See [docs/CI_CD.md](docs/CI_CD.md).
