# Deploying on Kuber (portal.kuber.co.zw)

Kuber hosts Docker containers. Their client portal is invitation-only and its options aren't public, so this guide covers what the container needs, the questions to confirm with Kuber, and each way they might take the app.

## Two images now

The repo no longer has a root `Dockerfile`. Kuber needs **two apps**, one per piece:

| App | Build from | Image | Port | Notes |
|---|---|---|---|---|
| API | `Dockerfile` at the root of the `api.atomcchickens` repo | `ghcr.io/kuber-technologies-group/atomcchickens-api` | 3000 | Everything below applies to this one: volume, env vars, single instance |
| Website | `web/Dockerfile`, context `web/` | `ghcr.io/kuber-technologies-group/atomcchickens-web` | 80 | Public entry point for `www.atomcchickens.co.zw`. Set `API_UPSTREAM` to the API app's internal address, and keep its proxy upload limit ≥ 16 MB |

There are two ways to connect them:

- **API on its own domain** (e.g. `api.atomcchickens.co.zw`): set `VITE_API_URL=https://api.atomcchickens.co.zw` in `web/.env.production` and commit it, and give the API app `CORS_ORIGINS=https://www.atomcchickens.co.zw,https://atomcchickens.co.zw`. Keep `COOKIE_SAMESITE=strict`, since both are on `atomcchickens.co.zw`. `API_UPSTREAM` is then unused.
- **One domain:** leave `VITE_API_URL` empty. The **website app** gets the domain and forwards `/api` and `/uploads` to the API (`API_UPSTREAM`). If Kuber can run compose files, use each repo's `docker-compose.yml` (Option D). Ask Kuber whether apps can reach each other by an internal hostname; if not, `API_UPSTREAM` must be the API's public URL, and then the API's own domain must not be what visitors use.

## What the API container needs

| Setting | Value |
|---|---|
| Image | Built from the `api.atomcchickens` repo's `Dockerfile` (`linux/amd64`) |
| Container port | **3000** (HTTP) |
| Persistent volume | Mounted at **`/data`** (absolute path; leave `DATA_DIR` unset). `./data` also works, as `/app/data` with `DATA_DIR=./data`. Holds the database and every uploaded photo. **Without it, all posts and photos are lost on each redeploy.** |
| User | Runs as `node` (uid 1000) and never chowns at start-up, so it works with Kuber's dropped capabilities. A new volume takes that owner automatically |
| Instances | **Exactly 1** (SQLite can't be shared between copies) |
| HTTPS | Required: admin login cookies only work over HTTPS |
| Health check | `GET /api/health` returns `{"ok":true}` |
| Upload size | Kuber's proxy must allow request bodies of at least **16 MB** (photo uploads) |

### Environment variables

| Variable | Set to | Notes |
|---|---|---|
| `TRUST_PROXY` | `true` | Kuber's HTTPS layer sits in front of the container |
| `ADMIN_EMAIL` | owner's email | First start only: creates the admin |
| `ADMIN_NAME` | e.g. `Atomc Chickens` | Shown as the author on new posts |
| `ADMIN_PASSWORD` | a strong password (10+ characters) | **Remove it after the first successful login.** It's ignored once an admin exists, so it can't reset anything later |
| `MAX_UPLOAD_MB` | `15` (default) | Optional |
| `IMPORT_LEGACY_POSTS` | `true` (default) | The 3 posts from the old site are imported once on first start |

No shell access is needed: the admin and the old posts are set up automatically on first start.

## Questions to confirm with Kuber

1. **How do you take a Docker app?** Building from a Git repo, pulling from a registry (Docker Hub / GHCR), a `docker-compose.yml`, or uploading an image file?
2. **Persistent storage:** can a volume be mounted at `/data`, and does it survive redeploys and restarts?
3. **HTTPS and domain:** do you terminate TLS for `www.atomcchickens.co.zw` and forward to container port 3000 with `X-Forwarded-Proto` / `X-Forwarded-Host` headers?
4. **Upload limit:** what's the maximum request size on your proxy? It needs to be at least 16 MB. Nginx's default is 1 MB, which would break photo uploads.
5. **Environment variables:** can we set them in the portal, and are they kept secret?
6. **Backups:** do you back up volumes? If so, how often, and how do we restore one?
7. **Logs:** where can we see the container's output?

## Option A: Kuber builds from the Git repository
Point them at `main`, once per app: the `api.atomcchickens` repository (root `Dockerfile`, root context) for the API, and this repository's `web/Dockerfile` with context `web/` for the website. Neither needs build arguments.

## Option B: pull the image from GHCR (recommended)
CI publishes the image automatically (see [CI_CD.md](./CI_CD.md)). Give Kuber:
- the images `ghcr.io/kuber-technologies-group/atomcchickens-api:latest` and `…/atomcchickens-web:latest` (or a release tag such as `1.0.0`), and
- if the package is private, a GitHub token with only `read:packages` for `docker login ghcr.io`.

If Kuber offers a redeploy webhook, save it as the `KUBER_DEPLOY_WEBHOOK` repository secret, and every push to `main` will redeploy.

### Pushing an image by hand
```powershell
docker build --platform linux/amd64 -t <registry>/atomcchickens-api:1.0.0 ./server
docker build --platform linux/amd64 -t <registry>/atomcchickens-web:1.0.0 ./web
docker push <registry>/atomcchickens-api:1.0.0
docker push <registry>/atomcchickens-web:1.0.0
```
Give Kuber the image name and any pull credentials. Use a new tag per release, so rolling back is a one-line change.

## Option C: upload an image file
```powershell
docker build --platform linux/amd64 -t atomcchickens-api:1.0.0 ./server
docker build --platform linux/amd64 -t atomcchickens-web:1.0.0 ./web
docker save -o atomcchickens-api-1.0.0.tar atomcchickens-api:1.0.0
docker save -o atomcchickens-web-1.0.0.tar atomcchickens-web:1.0.0
```
Upload both `.tar` files through the portal (the API image is the larger, roughly 400 MB; compress if the portal accepts `.tar.gz`).

## Option D: docker compose
If Kuber runs compose files, deploy two compose apps: the `api.atomcchickens` repo's `docker-compose.yml` (API settings in its `.env`, see its `.env.example`; it sets `TRUST_PROXY=true`) and this repo's `docker-compose.yml` (website, see `.env.example`). Both must run on the same Docker host so they share the `atomc` network. The API's compose also publishes port 3001 (`API_PORT`); don't route visitors to it when the site proxies `/api`.

## After the first deploy
1. Open `https://www.atomcchickens.co.zw/api/health` and check that it shows `{"ok":true}`.
2. Log in at `/admin/login` with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
3. **Remove `ADMIN_PASSWORD`** from the portal's environment settings and redeploy.
4. Check that the blog shows the 3 old posts, then upload a test photo to the gallery.
5. Redeploy once more and confirm the test photo is still there. This proves the `/data` volume persists.
6. Edit the "Wood Ash Dust Bath" post and upload a cover image (the old Facebook image link has expired).
7. Once everything works, move DNS off Vercel and pause the Supabase project.

## Updating the site
Deploy new images the same way; each piece can be redeployed alone. Database changes are applied automatically on start, and data in `/data` is kept.

## If something goes wrong
| Symptom | Likely cause |
|---|---|
| Container exits with "the data folder … is not writable" | The volume was created by an earlier release that ran as root (or is read-only). Once, on the VPS: `chown -R 1000:1000` on the volume's folder, or delete the volume if it holds nothing yet |
| `chown: changing ownership of './data': Operation not permitted` | An image from before the fix (it chowned at start-up, which Kuber's dropped capabilities forbid). Redeploy the current API image |
| Login seems to work but you're immediately logged out | The site is served over plain HTTP. Enable HTTPS |
| Every admin action fails with "Cross-site request blocked" | `TRUST_PROXY` isn't `true`, or Kuber's proxy doesn't forward the `Host` / `X-Forwarded-Host` header |
| Photo uploads fail with 413 | The proxy upload limit is too low (question 4) |
| Posts and photos vanish after a redeploy | No persistent volume at `/data` (question 2) |
