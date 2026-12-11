# Deployment & Operations

> **Hosting on Kuber?** Follow [DEPLOY_KUBER.md](./DEPLOY_KUBER.md).

The site is two Docker images from two repos: `web` (this repo: nginx + the built site, port 80) and `api` (the `api.atomcchickens` repo, port 3000). Each repo has its own `docker-compose.yml`, and they run as separate compose projects that share the Docker network `atomc`; nginx in `web` forwards `/api` and `/uploads` to `http://api:3000` on it. Set `HOST_PORT` if port 3000 is taken on the host. You need:
- the `web` port exposed (put HTTPS in front of it), and
- a persistent volume mounted at `/data` on `api` (the API's compose uses `atomcchickens_atomc-data`).

On different hosts, run each image on its own and set the web container's `API_UPSTREAM` to the API's address. The two must still be reached from the browser on one origin (the web container does that), unless the site is built with `VITE_API_URL`.

## First deploy

```sh
(cd ../api.atomcchickens && docker compose up --build -d)   # the API, with ADMIN_* set in its .env
docker compose up --build -d                                # the website
```

On first start the server:
- creates the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME`, if they are set and no admin exists. Remove the password afterwards;
- imports the 3 posts from the old site, once.

If you have shell access, you can also manage admins directly:
```sh
cd ../api.atomcchickens && docker compose exec api npm run create-admin -- owner@example.com "Owner Name"
```
`create-admin` prompts for a password (minimum 10 characters). Running it again for the same email resets that admin's password and signs them out everywhere.

The container runs as the unprivileged `node` user (uid 1000) and never changes file owners at start-up, so it works on hosts that drop all capabilities. A new volume at `/data` takes that owner automatically; one created earlier as root needs `chown -R 1000:1000` on its folder once, on the host.

## HTTPS / reverse proxy

Cookies are `Secure` in production, so the site **must** be served over HTTPS. The API's compose sets `TRUST_PROXY=true` (the web container is its proxy). For plain-HTTP testing only, set `COOKIE_SECURE=false`.

| Host | Notes |
|---|---|
| VPS (Hetzner, DigitalOcean, Contabo…) | Run compose, and put Caddy in front: `caddy reverse-proxy --from www.atomcchickens.co.zw --to localhost:3000` (the web container's published port) gives automatic HTTPS |
| Fly.io | Two apps, one per Dockerfile (`web/` here, and the root of the `api.atomcchickens` repo). Give the API a volume at `/data` and run 1 machine only (SQLite). Point the web app's `API_UPSTREAM` at the API's internal address |
| Railway / Render | Two services, one per Dockerfile. Attach a persistent disk at `/data` to the API, single instance |

SQLite means **one instance only**. Don't scale horizontally.

Vercel can't run this container. `vercel.json` is left in place for `main`; remove it once DNS points to the new host.

## Backups

Everything (posts, photos, admins) lives in the `atomc-data` volume. Back it up nightly:

```sh
cd ../api.atomcchickens
docker compose exec api node -e "const {DatabaseSync}=require('node:sqlite');new DatabaseSync('/data/app.db').exec(\"VACUUM INTO '/data/backup.db'\")"
docker run --rm -v atomcchickens_atomc-data:/data -v "$PWD":/out alpine \
  tar czf /out/atomc-backup-$(date +%F).tgz -C /data backup.db uploads
```

Keep copies off the server, e.g. synced to cloud storage.

## Updating

```sh
git pull && docker compose up --build -d   # in whichever repo changed; the other keeps running
```

Database migrations run automatically on startup.

## Health

`GET /api/health` returns `{ "ok": true }`. Docker marks the container unhealthy if it fails.
