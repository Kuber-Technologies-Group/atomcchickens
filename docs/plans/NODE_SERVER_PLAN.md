# Plan — Replace Supabase with a small Node server (containerised)

**Branch:** `feature/node-server`
**Goal:** One small Node server handles the **blog** and the **gallery** (data, image uploads, admin login). Supabase is removed completely. Everything ships as one Docker container.
**Status:** ✅ Implemented on this branch (approved 2026-12-04). Differences from the plan:
- Node's built-in `node:sqlite` instead of `better-sqlite3`, and `crypto.scrypt` instead of `argon2`, so the only native dependency is `sharp`.
- Node 24 runs the TypeScript directly, with no build step.
- No `SESSION_SECRET`: sessions are random tokens stored hashed, so nothing needs signing.
- Reordering uses ←/→ buttons and "Move to front" (`POST /api/gallery/:id/move`) instead of drag-and-drop.
- HEIC uploads are rejected with instructions, because sharp's prebuilt binaries can't decode them.
- Added `GET /api/gallery/:id` for shared photo links.

See [ARCHITECTURE.md](../ARCHITECTURE.md) for the result.

## Assumptions (confirm or correct)
1. **Supabase goes completely:** client, generated types, `supabase/` folder, dependency and env vars.
2. **No public user accounts.** Signup is removed. Only admins log in, to write posts and manage photos. The forum plan is parked until it is re-planned on this server.
3. **Breeds become static data** in the frontend (`src/data/breeds.ts`). There are only 6 rows and they change rarely, so they don't need the server.
4. **Images are stored on the container's own disk** (a Docker volume). Thumbnails are made with `sharp`. ImageKit is dropped too.
   *Alternative:* keep ImageKit and only have the server sign uploads. Say if you prefer that.
5. **The container serves both the built website and the API** from one origin. This means no CORS, simple cookies, and one thing to deploy. Vercel can't run containers, so hosting moves to a VPS, Fly.io, Railway or Render.

## Architecture

```
┌──────────── Docker container (node:22-slim) ────────────┐
│  Fastify server :3000                                   │
│   ├─ /api/*        JSON API (auth, blog, gallery)       │
│   ├─ /uploads/*    processed images (immutable cache)   │
│   └─ /*            built React SPA (dist/) + fallback   │
│                                                         │
│  /data  (volume)                                        │
│   ├─ app.db        SQLite (better-sqlite3)              │
│   └─ uploads/      gallery + blog images                │
└─────────────────────────────────────────────────────────┘
```

| Concern | Choice | Why |
|---|---|---|
| Runtime | Node 22 + TypeScript | Same language as the frontend |
| Framework | **Fastify** (+ `@fastify/static`, `@fastify/multipart`, `@fastify/cookie`, `@fastify/rate-limit`, `@fastify/helmet`) | Small, fast, built-in schema validation |
| Database | **SQLite** via `better-sqlite3` | No extra container; plenty for this traffic; backup = copy one file |
| Validation | `zod` (already a frontend dependency) | Same schemas can be shared |
| Passwords | `argon2` | Current best practice |
| Sessions | Signed, httpOnly, `SameSite=Strict`, `Secure` cookie holding a session id stored in SQLite | Can be revoked, no tokens in JS |
| Images | `sharp` → WebP at 400 / 800 / 1600 px + original; **EXIF stripped** (removes GPS location from phone photos) | Fast pages, privacy |
| Tests | `vitest` + `fastify.inject()` | No running server needed |

## Database schema (SQLite)

```sql
admins      (id TEXT PK, email TEXT UNIQUE, name TEXT, password_hash TEXT, created_at TEXT)
sessions    (id TEXT PK, admin_id TEXT → admins, expires_at TEXT)
blog_posts  (id TEXT PK, slug TEXT UNIQUE, title TEXT, content TEXT, excerpt TEXT,
             cover_image TEXT, is_featured INT, status TEXT CHECK (draft|published),
             author_name TEXT, created_at TEXT, updated_at TEXT, published_at TEXT)
gallery_photos (id TEXT PK, title TEXT, caption TEXT, alt_text TEXT,
             category TEXT CHECK (Birds|Awards|Farm|Chicks|Eggs|Events),
             file_key TEXT, width INT, height INT, sort_order INT, is_featured INT,
             created_at TEXT)
schema_version (version INT)
```
Migrations are plain numbered SQL files in `api.atomcchickens/migrations/`, applied at startup.

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/login` | — (rate-limited 5/min/IP) | Email + password → session cookie |
| POST | `/api/auth/logout` | admin | End session |
| GET | `/api/auth/me` | — | `{ admin: {name,email} \| null }` |
| GET | `/api/blog?page=&limit=` | — | Published posts (admins also see drafts) |
| GET | `/api/blog/:slug` | — | One post; old `title-<uuid>` links resolve and return the canonical slug |
| POST | `/api/blog` | admin | Create (slug generated from title, de-duplicated) |
| PATCH | `/api/blog/:id` | admin | Update |
| DELETE | `/api/blog/:id` | admin | Delete |
| POST | `/api/uploads/image` | admin | Blog cover upload → returns URLs |
| GET | `/api/gallery?category=&page=` | — | Photos + per-category counts |
| POST | `/api/gallery` | admin | Multipart upload (≤ 15 MB, JPEG/PNG/WEBP/HEIC checked by `sharp`, not by file extension) |
| PATCH | `/api/gallery/:id` | admin | Edit title / caption / category / featured |
| PUT | `/api/gallery/order` | admin | Save new sort order `[{id, sort_order}]` |
| DELETE | `/api/gallery/:id` | admin | Delete row + image files |
| GET | `/api/health` | — | Container health check |

Images are served from `/uploads/<key>-{400,800,1600}.webp` with `Cache-Control: public, max-age=31536000, immutable`.

## Repository changes

### Added
```
server/
  package.json, tsconfig.json
  migrations/001_init.sql
  src/index.ts            app bootstrap, static SPA + fallback
  src/db.ts               connection + migration runner
  src/auth.ts             argon2, sessions, requireAdmin hook
  src/images.ts           sharp pipeline, file storage
  src/routes/{auth,blog,gallery,uploads}.ts
  src/scripts/create-admin.ts      npm run create-admin -- email name
  src/scripts/import-supabase.ts   one-off: pull the 3 live posts into SQLite
  test/*.test.ts
src/lib/api.ts            small fetch wrapper (credentials: 'include', JSON errors)
src/hooks/useBlog.ts      TanStack Query: useBlogPosts, useBlogPost, mutations
src/data/breeds.ts        the 6 breeds, exported from the current DB
src/pages/AdminLogin.tsx  /admin/login (replaces the login/signup modal)
Dockerfile                multi-stage: build SPA → build server → slim runtime
docker-compose.yml        app service + `data` volume + healthcheck
.dockerignore, .env.example
```

### Changed
| File | Change |
|---|---|
| `src/contexts/AuthContext.tsx` | Uses `/api/auth/me`, `login`, `logout`; no signup; doesn't block rendering while loading |
| `src/components/Navigation.tsx` | Remove login/signup modals; show "Admin" + Logout only when signed in |
| `src/hooks/useGallery.ts` | TanStack Query against `/api/gallery`; Realtime removed |
| `src/components/gallery/GalleryUploadPanel.tsx` | XHR multipart to `/api/gallery` (keeps the progress bar) |
| `src/components/gallery/GalleryGrid.tsx`, `GalleryLightbox.tsx` | `srcset` thumbnails, aspect ratio from width/height, admin Edit/Delete |
| `src/components/blog/BlogPostForm.tsx` | Uses API; cover image upload instead of a pasted URL |
| `src/components/blog/BlogPostDetail.tsx`, `src/pages/Blog.tsx`, `src/pages/BlogPost.tsx` | Use the new hooks; route by real slug; AlertDialog instead of `confirm()` |
| `src/hooks/useBreeds.ts` | Reads `src/data/breeds.ts` (same return shape, so the pages don't change) |
| `src/types/*.ts` | Match the API response shapes |
| `src/App.tsx` | Add `/admin/login` |
| `vite.config.ts` | Dev proxy `/api` and `/uploads` → `http://localhost:3000` |
| `package.json` | Remove `@supabase/supabase-js`; add `dev:server` / `dev:all` scripts |
| `.gitignore` | Add `.env`, `data/` |
| `docs/*` | Update ARCHITECTURE, BLOG, GALLERY, ROADMAP |

### Removed
`src/integrations/supabase/` · `supabase/` (config + migrations) · `src/components/blog/AuthForms.tsx` (SignupForm, LoginForm moved to the admin page) · Supabase and ImageKit env vars · `.env` from git tracking (`git rm --cached`) · `vercel.json` (only if you leave Vercel)

## Container

- **Dockerfile:** Stage 1 builds the SPA (`npm ci && npm run build`). Stage 2 builds the server. Stage 3 is `node:22-slim` with production dependencies only, a non-root `node` user, `VOLUME /data`, `EXPOSE 3000`, and `HEALTHCHECK` on `/api/health`.
- **docker-compose.yml:** `app` service, named volume `atomc-data:/data`, `env_file: .env`, `restart: unless-stopped`. Optional `caddy` service for automatic HTTPS on a VPS.
- **Env vars:** `PORT`, `DATA_DIR=/data`, `SESSION_SECRET`, `PUBLIC_URL`, `NODE_ENV`.
- **Backups:** a nightly `sqlite3 app.db ".backup"` plus a tar of `uploads/`, documented in the README. Losing the volume means losing every post and photo.

## Data migration (one-off)
1. Export the 6 breeds from Supabase → `src/data/breeds.ts`.
2. `import-supabase.ts` pulls the 3 published posts, using the public read API, into SQLite with their existing UUIDs. This keeps old links working.
3. The gallery has 0 photos, so there is nothing to move.
4. Create the admin account with `create-admin`.
5. Once the new site is live and checked, pause or delete the Supabase project (your decision; nothing is deleted from this branch).

## Work order (each a commit on the branch)
1. Server skeleton, SQLite migrations, health check, Dockerfile + compose → `docker compose up` serves the current SPA
2. Admin auth + `create-admin` script + `/admin/login`
3. Blog API + frontend switch-over + Supabase import script
4. Gallery API with `sharp` pipeline + frontend switch-over (upload, edit, delete, reorder, thumbnails)
5. Breeds to static data; remove Supabase code, dependency, env vars and folder
6. API tests, `npm run build` + lint + type-check clean, docs updated

## Done when
- [ ] `docker compose up --build` on a clean machine serves the full site at `http://localhost:3000`
- [ ] `grep -ri supabase src server` returns nothing
- [ ] An admin can log in, create/edit/delete a post, and upload/edit/reorder/delete photos. Everything survives a container restart (volume).
- [ ] Logged-out requests to write endpoints get 401 (covered by tests)
- [ ] Old blog URLs (`/blog/title-<uuid>`) still open the right post
- [ ] Uploaded photos have no GPS EXIF data, and the gallery grid loads 400 px WebP thumbnails

## Decisions needed from you
1. Hosting target: VPS with Docker, Fly.io, Railway or Render? (This affects whether Caddy is included and how the volume is set up.)
2. Images: local disk (recommended) or keep ImageKit?
3. The forum: park it, or re-plan it on this server later?
