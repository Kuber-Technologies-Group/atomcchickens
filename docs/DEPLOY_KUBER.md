# Deploying on Kuber (portal.kuber.co.zw)

Kuber hosts Docker containers. Their client portal is invitation-only and its options aren't public, so this guide covers what the container needs, the questions to confirm with Kuber, and each way they might take the app.

## What the container needs

| Setting | Value |
|---|---|
| Image | Built from the `Dockerfile` in the repo root (`linux/amd64`) |
| Container port | **3000** (HTTP) |
| Persistent volume | Mounted at **`/data`**. Holds the database and every uploaded photo. **Without it, all posts and photos are lost on each redeploy.** |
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
Point them at this repository and the `feature/node-server` branch (or `main` once merged). The `Dockerfile` is in the repo root and needs no build arguments.

## Option B: pull the image from GHCR (recommended)
CI publishes the image automatically (see [CI_CD.md](./CI_CD.md)). Give Kuber:
- the image `ghcr.io/kuber-technologies-group/atomcchickens:latest` (or a release tag such as `1.0.0`), and
- if the package is private, a GitHub token with only `read:packages` for `docker login ghcr.io`.

If Kuber offers a redeploy webhook, save it as the `KUBER_DEPLOY_WEBHOOK` repository secret, and every push to `main` will redeploy.

### Pushing an image by hand
```powershell
docker build --platform linux/amd64 -t <registry>/atomcchickens:1.0.0 .
docker push <registry>/atomcchickens:1.0.0
```
Give Kuber the image name and any pull credentials. Use a new tag per release, so rolling back is a one-line change.

## Option C: upload an image file
```powershell
docker build --platform linux/amd64 -t atomcchickens:1.0.0 .
docker save -o atomcchickens-1.0.0.tar atomcchickens:1.0.0
```
Upload `atomcchickens-1.0.0.tar` through the portal. The file is around 430 MB, so compress it if the portal accepts `.tar.gz`.

## Option D: docker compose
If Kuber runs compose files, use `docker-compose.yml` from the repo, with the variables above in a `.env` file next to it (see `.env.example`). Set `TRUST_PROXY=true`.

## After the first deploy
1. Open `https://www.atomcchickens.co.zw/api/health` and check that it shows `{"ok":true}`.
2. Log in at `/admin/login` with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
3. **Remove `ADMIN_PASSWORD`** from the portal's environment settings and redeploy.
4. Check that the blog shows the 3 old posts, then upload a test photo to the gallery.
5. Redeploy once more and confirm the test photo is still there. This proves the `/data` volume persists.
6. Edit the "Wood Ash Dust Bath" post and upload a cover image (the old Facebook image link has expired).
7. Once everything works, move DNS off Vercel and pause the Supabase project.

## Updating the site
Deploy a new image the same way. Database changes are applied automatically on start, and data in `/data` is kept.

## If something goes wrong
| Symptom | Likely cause |
|---|---|
| Container exits with "`/data` is not writable" | The volume is read-only or mounted with a fixed user; ask Kuber to make it writable |
| Login seems to work but you're immediately logged out | The site is served over plain HTTP. Enable HTTPS |
| Every admin action fails with "Cross-site request blocked" | `TRUST_PROXY` isn't `true`, or Kuber's proxy doesn't forward the `Host` / `X-Forwarded-Host` header |
| Photo uploads fail with 413 | The proxy upload limit is too low (question 4) |
| Posts and photos vanish after a redeploy | No persistent volume at `/data` (question 2) |
