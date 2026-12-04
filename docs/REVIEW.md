# Site Review — 2026-12-04

> **Status update:** findings #1–#8, #13 and #14 are resolved on `feature/node-server`, where Supabase was replaced by a Node server, so the RLS findings no longer apply. #9–#12 remain open. See [ROADMAP.md](./ROADMAP.md).

Scope: the code on `main` (`ceb1dce`) plus read-only checks against the live Supabase project. Priorities: **P0** = broken or a security issue, **P1** = should fix soon, **P2** = improvement.

## P0 — Broken / security

| # | Area | Finding | Fix |
|---|---|---|---|
| 1 | Gallery | ImageKit uploads send an empty `signature`/`token`/`expire`, so every upload is rejected. Live gallery has 0 photos. | Edge Function that signs uploads ([GALLERY_PLAN](./plans/GALLERY_PLAN.md) §1) |
| 2 | Gallery | `gallery_photos` table has no migration, so its RLS is unknown. If insert is open to any signed-in user, anyone who signs up could add photos. | Write a migration with explicit admin-only write policies |
| 3 | Auth/RLS | `blog_admins` has `select using (true)`, so anyone can list admin emails with the public key. | Replace with an `is_admin()` SQL function (security definer) and drop public select |
| 4 | Auth/RLS | Blog write policies read `auth.users` from inside RLS, which normally fails with "permission denied". | Use `auth.jwt() ->> 'email'` or `is_admin()` |

## P1 — Should fix

| # | Area | Finding |
|---|---|---|
| 5 | Roles | Admin is an email allow-list tied to the blog. The forum needs roles (member / moderator / admin), so introduce a `profiles` table with `role` now. |
| 6 | Auth UX | Open signup with no purpose today: users can create accounts but can do nothing. Either hide signup until the forum ships, or make it the forum onboarding. |
| 7 | Auth UX | `AuthProvider` blocks the entire app render until the session check finishes, which shows a blank page on slow connections. Render children immediately and gate only admin UI on `loading`. |
| 8 | Blog | Edit from the list page is dead code (`editingPost` never set). Delete uses `window.confirm`. |
| 9 | SEO | SPA: per-page Helmet tags are invisible to WhatsApp/Facebook crawlers, so every shared link previews as the homepage. Prerender (e.g. `vite-plugin-prerender` / `vite-ssg`) or a Vercel Edge Middleware OG endpoint for `/blog/*` and `/breeds/*`. |
| 10 | SEO | No `sitemap.xml` or blog RSS. `index.html` `og:image` is relative (`/logo-chick.jpg`); crawlers need an absolute URL. |
| 11 | Perf | Images are hot-linked from Pixabay, Google `encrypted-tbn0` thumbnails and a third-party blob store (breed seed data). These can disappear and the Google thumbnails are low-res. Move them to ImageKit. |
| 12 | Perf | Data fetching is mixed: breeds use TanStack Query, blog and gallery use hand-rolled `useState`/`useEffect` + Realtime. Standardise on Query (caching, retries, dedupe). |
| 13 | Repo | `.env` is committed. Its keys are publishable, but add `.env` to `.gitignore`, keep a `.env.example`, and keep secrets in Supabase/Vercel. |
| 14 | Repo | README is still Lovable boilerplate. Point it to `docs/`. |

## P2 — Improvements

- Accessibility: lightbox and upload modal lack `role="dialog"`, focus trap and labelled close buttons. Category filter buttons need `aria-pressed`. Check `charcoal/40`–`/60` text on cream for contrast.
- Lightbox: swipe on mobile, cap the dots (e.g. "12 / 87" counter instead), preload neighbouring images.
- Loading states: shadcn `Skeleton` cards instead of spinners for blog and gallery.
- Contact: the WhatsApp hand-off is right for this market. Consider also saving enquiries to a `contact_messages` table so leads aren't lost if WhatsApp isn't opened.
- Analytics: Google Analytics (gtag) is already loaded in `index.html`. Consider adding events for WhatsApp clicks per breed and post.
- `lovable-tagger` and many unused shadcn components add little cost but some noise. Prune once Lovable is no longer used.

## What's working well
- Clean, consistent visual identity (Playfair + Inter, warm brown/cream palette).
- Breeds are data-driven from Supabase with detail pages and slugs.
- WhatsApp-first contact (FAB + prefilled form) suits the audience.
- An SEO component is already wired on every page.
- Blog content is rendered as plain text, so there is no XSS risk today.
