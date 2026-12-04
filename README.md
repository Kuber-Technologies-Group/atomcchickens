# Atomc Chickens

Website for Atomc Chickens, exotic poultry breeders in Bulawayo, Zimbabwe. Live at https://www.atomcchickens.co.zw.

- **Frontend:** React + Vite + Tailwind + shadcn/ui (`src/`)
- **Backend:** a small Node server for the blog and gallery (`server/`), with SQLite storage and `sharp` for images
- **Deployment:** one Docker container that serves both the site and the API

Full documentation is in [docs/](docs/README.md).

## Run it with Docker

```sh
docker compose up --build -d
docker compose exec app npm run create-admin -- you@example.com "Your Name"   # prompts for a password
docker compose exec app npm run import-legacy                                  # optional: import the old blog posts
```

Open http://localhost:3000. Admins log in at `/admin/login`.

## Develop locally

Requires Node 24+.

```sh
npm install && npm --prefix server install
npm run dev:server     # API on http://localhost:3000 (data stored in server/data/)
npm run dev            # site on http://localhost:8080; /api and /uploads are proxied to :3000
```

Create a local admin with `npm --prefix server run create-admin -- you@example.com "Your Name"`.

## Checks

```sh
npm run test:server    # API tests
npm run build          # production build of the site
npm run lint
```
