# CI/CD

Workflow: [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml) (GitHub Actions).

## What runs when

| Event | Test & build (server, web) | Docker images + smoke tests + stack | Publish to GHCR | Deploy to Kuber |
|---|---|---|---|---|
| Push to any branch / pull request | ✅ | ✅ | — | — |
| Push to `main` | ✅ | ✅ | ✅ `latest`, `main`, `sha-…` | ✅ if webhook set |
| Tag `v1.2.3` | ✅ | ✅ | ✅ `1.2.3`, `1.2`, `sha-…` | ✅ if webhook set |
| Manual run (Actions → CI/CD → Run workflow) | ✅ | ✅ | ✅ `<branch>`, `sha-…` | — |

**Test & build:** two independent jobs. `server`: type-check, API tests and compile to `dist/`. `web`: type-check and production build. Web lint also runs, but doesn't block yet, because of pre-existing errors in `web/src/components/ui/*` and `web/tailwind.config.ts`.

**Docker image:** builds `web` (context `web/`) with layer caching, then runs its smoke test. The API image is built, smoke-tested and published by the separate `api.atomcchickens` repo's own workflow (same image name, `ghcr.io/kuber-technologies-group/atomcchickens-api`); the stack job here pulls its `latest` tag.

The API repo's `scripts/smoke-test.sh` starts the API image like Kuber does (all capabilities dropped, `no-new-privileges`; admin from env vars, HTTPS proxy headers) and checks:
- a volume left owned by root fails with a clear message
- `DATA_DIR=./data` with a volume at `/app/data` works
- health
- it serves no website (API only)
- it runs as non-root
- the old posts were imported
- admin login sets a Secure cookie
- a photo upload works

`web/scripts/smoke-test.sh` starts the web image with no API behind it and checks health, the SPA routes, immutable asset caching, and that `/api` is proxied (502 until an API exists).

**Stack:** `scripts/smoke-stack.sh` starts the site with this repo's compose file and the published API image as its own container on the same network, then checks the two together through the web container: health, site, imported posts, admin login (same-origin check), photo upload, and the image served from `/uploads`.

Run them locally with `bash scripts/smoke-test.sh <image>` (in the API repo), `bash web/scripts/smoke-test.sh <image>` and `bash scripts/smoke-stack.sh`.

## The images

```
ghcr.io/kuber-technologies-group/atomcchickens-api:<tag>
ghcr.io/kuber-technologies-group/atomcchickens-web:<tag>
```

Both get the same tags:

| Tag | Meaning |
|---|---|
| `latest` | Newest build of `main` |
| `1.2.3` / `1.2` | Releases (from git tags `v1.2.3`) |
| `sha-abc1234` | An exact commit. Use this to pin or roll back |
| `<branch>` | Manual builds of a branch |

## One-time setup

1. **Allow Actions to publish packages.** In the Kuber-Technologies-Group organisation, go to Settings → Actions → General → Workflow permissions. Either allow read and write, or rely on the workflow's own `packages: write`. Under Settings → Packages, Actions must be allowed to create packages.
2. **After the first publish**, open each package (organisation → Packages → `atomcchickens-api`, `atomcchickens-web`):
   - link it to the repository, and
   - either make it **public** (anyone can pull it, but the image contains no secrets), **or** keep it private and give Kuber a pull credential: a GitHub token with only `read:packages`, used as `docker login ghcr.io`.
3. **Optional automatic deploys:** if Kuber's portal offers a "redeploy" webhook URL, save it as the repository secret `KUBER_DEPLOY_WEBHOOK`. The deploy job runs in the `production` environment. Add required reviewers there if each deploy should need a manual approval. Without the secret, the job just leaves a note, and you redeploy in the portal.

## Releasing

```powershell
git tag v1.0.0
git push origin v1.0.0
```

The run publishes `…/atomcchickens-api:1.0.0` and `…/atomcchickens-web:1.0.0`. Point Kuber at that tag, or at `latest` if they should always track `main`. To roll back, point Kuber at the previous version or `sha-` tag.

## The Kuber deploy step

The last job still posts the commit to the single Kuber app hook it used before the split. With two images, Kuber needs a hook (and app) for each, and the build settings in the portal must point at the `Dockerfile` at the root of the `api.atomcchickens` repo and `web/Dockerfile` here (there is no root `Dockerfile` any more). Until that is set up, that job will fail or redeploy the wrong thing. Add one `curl` step per app, each with its own token secret.
