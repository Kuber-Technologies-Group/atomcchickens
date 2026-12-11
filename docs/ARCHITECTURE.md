# Architecture

> Branch `feature/node-server`. The previous Supabase setup is described in git history (`main`).

## Overview

Two standalone containers, built from separate folders:

```
browser ──▶ web  (nginx:alpine, port 80, built from web/)
             ├─ /*          built React site + SPA fallback
             └─ /api/*, /uploads/*  ──proxy──▶ api
                                                │
            api  (node:24-slim, port 3000, built from the api.atomcchickens repo)
             ├─ /api/*        JSON API: auth, blog, gallery
             ├─ /uploads/*    processed images (cached 1 year)
             └─ /data  (Docker volume "atomc-data")
                 ├─ app.db        SQLite database
                 └─ uploads/      gallery + blog images
```

By default the browser only talks to `web`, so the API sees one origin. When `web/.env.production` sets `VITE_API_URL`, the browser calls the API on its own domain instead, and the API allows that site through `CORS_ORIGINS` (the cross-site write check still rejects every other origin). Either piece can be built, tested, run and deployed without the other.

| Layer | Choice |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind, shadcn/ui, TanStack Query, react-router v6 |
| Server | Node 24 running TypeScript directly (type stripping, no build step), Fastify 5 |
| Database | SQLite through Node's built-in `node:sqlite`; migrations in `api.atomcchickens/migrations/` run at startup |
| Images | `sharp`: auto-rotate, strip EXIF/GPS, WebP at 400/800/1600 px + full-size JPEG (max 2560 px) |
| Auth | Admin-only. Passwords hashed with scrypt. Random session token in an httpOnly, SameSite=Strict cookie; only its SHA-256 hash is stored |
| SEO | `react-helmet-async` via `web/src/components/SEO.tsx`; Google Analytics in `index.html` |

## Routes (frontend, `web/src/App.tsx`)

| Path | Page | Data |
|---|---|---|
| `/` | `Index.tsx` | static + breeds |
| `/about`, `/services`, `/contact` | static pages | Contact opens WhatsApp with a prefilled message |
| `/breeds`, `/breeds/:slug` | `Breeds.tsx`, `BreedDetail.tsx` | static `src/data/breeds.ts` |
| `/gallery` | `Gallery.tsx` | `/api/gallery`; supports `?cat=Awards&photo=<id>` |
| `/blog`, `/blog/:slug` | `Blog.tsx`, `BlogPost.tsx` | `/api/blog` |
| `/admin/login` | `AdminLogin.tsx` | `/api/auth/login` |

## API (server)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/health` | — | Used by the Docker health check |
| POST | `/api/auth/login` | — | `{email,password}`; 5 attempts/min per IP |
| POST | `/api/auth/logout` | admin | |
| GET | `/api/auth/me` | — | `{admin}` or `{admin:null}` |
| GET | `/api/blog?limit&offset` | — | Published posts; admins also get drafts |
| GET | `/api/blog/:slug` | — | Also accepts legacy `title-<uuid>` slugs |
| POST / PATCH / DELETE | `/api/blog[/:id]` | admin | Slug is set on create and never changes |
| POST | `/api/uploads/image` | admin | Blog cover image, returns `urls` |
| GET | `/api/gallery?category&limit&offset` | — | `{photos,total,counts}` |
| GET | `/api/gallery/:id` | — | Single photo (for shared links) |
| POST | `/api/gallery` | admin | Multipart: `file`, `category`, `title?`, `caption?` |
| PATCH | `/api/gallery/:id` | admin | title, caption, alt_text, category, is_featured |
| POST | `/api/gallery/:id/move` | admin | `{direction: earlier\|later\|first}` |
| DELETE | `/api/gallery/:id` | admin | Deletes the row and the image files |

Writes from another origin are rejected (403). Errors are always `{ "error": "message" }`.

## Data model (`api.atomcchickens/migrations/001_init.sql`)

- `admins`: email (case-insensitive unique), name, password_hash
- `sessions`: id_hash, admin_id, expires_at (14 days)
- `blog_posts`: slug (unique), title, content (plain text), excerpt, image_url, is_featured (only one at a time), status `draft|published`, author_name, published_at
- `gallery_photos`: title, caption, alt_text, category (`Birds|Awards|Farm|Chicks|Eggs|Events`), file_key, width, height, sort_order, is_featured

## Configuration

See `api.atomcchickens/.env.example` (API) and `web/.env.example` (`API_UPSTREAM`, `MAX_UPLOAD_MB`). All API settings are optional: `PORT`, `DATA_DIR`, `STATIC_DIR` (optional; unset in the images), `TRUST_PROXY`, `COOKIE_SECURE`, `MAX_UPLOAD_MB`. The server holds no secrets.

## Repository layout

```
web/                 the site: own package.json, lockfile, Dockerfile, README
  src/               React app
  docker/            nginx config template + resolver script
  scripts/           smoke-test.sh for the web image
(API)               separate repo api.atomcchickens: own package.json, lockfile, Dockerfile, README
  src/               app.ts (plugins + routes), auth.ts, images.ts, db.ts, routes/, scripts/
  migrations/        numbered SQL files
  seed/              legacy-blog-posts.json (export of the 3 posts from the old database)
  test/              API tests (node --test)
  scripts/           smoke-test.sh for the API image
scripts/smoke-stack.sh   runs web (compose) + api (own container) on one network and checks them
docker-compose.yml       runs the website only; joins the shared "atomc" network the API's compose also joins
package.json             shortcuts only (npm run build / test / docker:build …)
docs/
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for running and backing up in production.
