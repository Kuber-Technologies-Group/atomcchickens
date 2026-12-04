# Deployment & Operations

> **Hosting on Kuber?** Follow [DEPLOY_KUBER.md](./DEPLOY_KUBER.md).

The site is one Docker image. Set `HOST_PORT` if port 3000 is taken on the host. It needs:
- port 3000 exposed (put HTTPS in front of it), and
- a persistent volume mounted at `/data`.

## First deploy

```sh
docker compose up --build -d
```

On first start the server:
- creates the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME`, if they are set and no admin exists. Remove the password afterwards;
- imports the 3 posts from the old site, once.

If you have shell access, you can also manage admins directly:
```sh
docker compose exec app npm run create-admin -- owner@example.com "Owner Name"
```
`create-admin` prompts for a password (minimum 10 characters). Running it again for the same email resets that admin's password and signs them out everywhere.

The container starts as root only to fix ownership of the `/data` volume, then runs the app as the unprivileged `node` user.

## HTTPS / reverse proxy

Cookies are `Secure` in production, so the site **must** be served over HTTPS. Behind a proxy, set `TRUST_PROXY=true`.

| Host | Notes |
|---|---|
| VPS (Hetzner, DigitalOcean, Contabo…) | Run compose, and put Caddy in front: `caddy reverse-proxy --from www.atomcchickens.co.zw --to localhost:3000` gives automatic HTTPS |
| Fly.io | `fly launch` detects the Dockerfile. Create a volume and mount it at `/data`. Run 1 machine only (SQLite) |
| Railway / Render | Deploy from the Dockerfile, attach a persistent disk at `/data`, single instance |

SQLite means **one instance only**. Don't scale horizontally.

Vercel can't run this container. `vercel.json` is left in place for `main`; remove it once DNS points to the new host.

## Backups

Everything (posts, photos, admins) lives in the `atomc-data` volume. Back it up nightly:

```sh
docker compose exec app node -e "const {DatabaseSync}=require('node:sqlite');new DatabaseSync('/data/app.db').exec(\"VACUUM INTO '/data/backup.db'\")"
docker run --rm -v atomcchickens_atomc-data:/data -v "$PWD":/out alpine \
  tar czf /out/atomc-backup-$(date +%F).tgz -C /data backup.db uploads
```

Keep copies off the server, e.g. synced to cloud storage.

## Updating

```sh
git pull && docker compose up --build -d
```

Database migrations run automatically on startup.

## Health

`GET /api/health` returns `{ "ok": true }`. Docker marks the container unhealthy if it fails.
