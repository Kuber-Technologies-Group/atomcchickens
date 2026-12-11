# Atomc Chickens — Project Docs

Website for Atomc Chickens (exotic poultry breeders, Bulawayo, Zimbabwe).
Live: https://www.atomcchickens.co.zw

## What exists today (branch `feature/node-server`)
| Doc | What it covers |
|---|---|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | The two standalone pieces (`web/` here, the API in the separate `api.atomcchickens` repo), Node API, data model, frontend routes, config |
| [DEPLOY_KUBER.md](./DEPLOY_KUBER.md) | **Deploying on Kuber** (portal.kuber.co.zw): settings, questions for Kuber, checklist |
| [CI_CD.md](./CI_CD.md) | GitHub Actions: tests, image build + smoke test, publishing to GHCR, releases |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | First deploy, HTTPS/hosting options, backups, updates |
| [features/BLOG.md](./features/BLOG.md) | Blog features, files, remaining gaps |
| [features/GALLERY.md](./features/GALLERY.md) | Gallery features, upload pipeline, remaining gaps |
| [REVIEW.md](./REVIEW.md) | Site review (Dec 2026) with the status of each finding |

## Plans
| Doc | Status |
|---|---|
| [plans/NODE_SERVER_PLAN.md](./plans/NODE_SERVER_PLAN.md) | **Implemented** on `feature/node-server` |
| [plans/GALLERY_PLAN.md](./plans/GALLERY_PLAN.md) | Mostly done by the Node server; Supabase-specific steps no longer apply |
| [plans/BLOG_PLAN.md](./plans/BLOG_PLAN.md) | Phase 1 done; Phase 2 (Markdown, categories, SEO) still open |
| [plans/FORUM_PLAN.md](./plans/FORUM_PLAN.md) | **Parked**: written for Supabase; needs re-planning on the Node server |
| [ROADMAP.md](./ROADMAP.md) | What's next |

## Quick start
See the [root README](../README.md); each piece also has its own: [web/](../web/README.md), and the API is the separate `api.atomcchickens` repo (see its README).
