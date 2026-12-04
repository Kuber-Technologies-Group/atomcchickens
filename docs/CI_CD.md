# CI/CD

Workflow: [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml) (GitHub Actions).

## What runs when

| Event | Test & build | Docker image + smoke test | Publish to GHCR | Deploy to Kuber |
|---|---|---|---|---|
| Push to any branch / pull request | ✅ | ✅ | — | — |
| Push to `main` | ✅ | ✅ | ✅ `latest`, `main`, `sha-…` | ✅ if webhook set |
| Tag `v1.2.3` | ✅ | ✅ | ✅ `1.2.3`, `1.2`, `sha-…` | ✅ if webhook set |
| Manual run (Actions → CI/CD → Run workflow) | ✅ | ✅ | ✅ `<branch>`, `sha-…` | — |

**Test & build:** server type-check and API tests, site type-check, and the production build. Lint also runs, but doesn't block yet, because of pre-existing errors in `src/components/ui/*` and `tailwind.config.ts`.

**Docker image:** builds `linux/amd64` with layer caching, then runs [`scripts/smoke-test.sh`](../scripts/smoke-test.sh). That script starts the image like a hosting portal would (volume owned by root, admin from env vars, HTTPS proxy headers) and checks:
- health
- the site is served
- it runs as non-root
- the old posts were imported
- admin login sets a Secure cookie
- a photo upload works

Run it locally with `bash scripts/smoke-test.sh <image>`.

## The image

```
ghcr.io/kuber-technologies-group/atomcchickens:<tag>
```

| Tag | Meaning |
|---|---|
| `latest` | Newest build of `main` |
| `1.2.3` / `1.2` | Releases (from git tags `v1.2.3`) |
| `sha-abc1234` | An exact commit. Use this to pin or roll back |
| `<branch>` | Manual builds of a branch |

## One-time setup

1. **Allow Actions to publish packages.** In the Kuber-Technologies-Group organisation, go to Settings → Actions → General → Workflow permissions. Either allow read and write, or rely on the workflow's own `packages: write`. Under Settings → Packages, Actions must be allowed to create packages.
2. **After the first publish**, open the package (organisation → Packages → `atomcchickens`):
   - link it to the repository, and
   - either make it **public** (anyone can pull it, but the image contains no secrets), **or** keep it private and give Kuber a pull credential: a GitHub token with only `read:packages`, used as `docker login ghcr.io`.
3. **Optional automatic deploys:** if Kuber's portal offers a "redeploy" webhook URL, save it as the repository secret `KUBER_DEPLOY_WEBHOOK`. The deploy job runs in the `production` environment. Add required reviewers there if each deploy should need a manual approval. Without the secret, the job just leaves a note, and you redeploy in the portal.

## Releasing

```powershell
git tag v1.0.0
git push origin v1.0.0
```

The run publishes `ghcr.io/kuber-technologies-group/atomcchickens:1.0.0`. Point Kuber at that tag, or at `latest` if they should always track `main`. To roll back, point Kuber at the previous version or `sha-` tag.
