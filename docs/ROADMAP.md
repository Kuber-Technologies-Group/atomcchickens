# Roadmap

IDs refer to [REVIEW.md](./REVIEW.md).

## ✅ Done on `feature/node-server`
- Replaced Supabase with a containerised Node server ([NODE_SERVER_PLAN](./plans/NODE_SERVER_PLAN.md))
- Working gallery: upload, edit, reorder, delete, thumbnails, pagination, share links (#1, #2)
- Blog fixes: admin-only API, drafts, stable slugs + legacy redirects, cover upload, delete dialog (#3, #4, #8)
- Admin-only auth, no open signup, site renders without waiting for auth (#5, #6, #7)
- `.env` untracked, `.env.example` added, README replaced (#13, #14)

## Next: go live (needs a decision)
- [x] Host chosen: Kuber (portal.kuber.co.zw), see [DEPLOY_KUBER.md](./DEPLOY_KUBER.md)
- [x] CI/CD builds, smoke-tests and publishes the image to GHCR ([CI_CD.md](./CI_CD.md))
- [ ] One-time GHCR setup: package visibility or a pull token for Kuber
- [ ] Confirm the open questions with Kuber (deploy method, `/data` volume, HTTPS, upload limit)
- [ ] Deploy, log in, remove `ADMIN_PASSWORD`, upload the first photos
- [ ] Point DNS at the new host; remove `vercel.json`; pause the Supabase project
- [ ] Set up nightly backups of the `/data` volume

## Phase 2: content & SEO
- [ ] Server-rendered `og:` tags for `/blog/:slug`, `/breeds/:slug` and `/gallery?photo=` so WhatsApp/Facebook previews work (#9). The Node server can inject them into `index.html`
- [ ] `sitemap.xml` + RSS served by the Node server; absolute `og:image` (#10)
- [ ] Blog: Markdown with sanitising, categories, search, related posts ([BLOG_PLAN](./plans/BLOG_PLAN.md) Phase 2)
- [ ] Move hot-linked breed/hero images into `/uploads` (#11)
- [ ] Featured-photos strip on the homepage; photos linked to breeds

## Phase 3: community
- [ ] Re-plan the forum on the Node server (public accounts, moderation, spam limits). [FORUM_PLAN](./plans/FORUM_PLAN.md) has the product scope; its Supabase/RLS parts need replacing

## Later
- Contact enquiries stored + admin inbox
- Admin dashboard (`/admin`)
- Breed editing for admins (currently edit `src/data/breeds.ts`)
- Content-Security-Policy (blocked today by inline Google Analytics / Lovable scripts)
