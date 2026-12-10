# Atomc Chickens

Website for Atomc Chickens, exotic poultry breeders in Bulawayo, Zimbabwe. Live at https://www.atomcchickens.co.zw.

- **Frontend:** React + Vite + Tailwind + shadcn/ui (`src/`)
- **Backend:** a small Node server for the blog and gallery (`server/`), with SQLite storage and `sharp` for images
- **Deployment:** one Docker container that serves both the site and the API

Full documentation is in [docs/](docs/README.md).

## Run it with Docker

```sh
# First start creates the admin from these, and imports the old blog posts once.
ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PASSWORD='a-long-password' docker compose up --build -d
```

Deploying to Kuber: see [docs/DEPLOY_KUBER.md](docs/DEPLOY_KUBER.md).

Open http://localhost:3000. Admins log in at `/admin/login`.

## Develop locally

Requires Node 24+.

```sh
npm install && npm --prefix server install
npm run dev:server     # API on http://localhost:3000 (data stored in server/data/)
npm run dev            # site on http://localhost:8080; /api and /uploads are proxied to :3000
```

Create a local admin with `npm --prefix server run create-admin -- you@example.com "Your Name"`.

## CI/CD

GitHub Actions tests every push, builds and smoke-tests the Docker image, and publishes it to `ghcr.io/kuber-technologies-group/atomcchickens` from `main` and `v*` tags. See [docs/CI_CD.md](docs/CI_CD.md).

## Checks

```sh
npm run test:server    # API tests
npm run build          # production build of the site
npm run lint
```
