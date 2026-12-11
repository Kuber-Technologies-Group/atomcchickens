# Plan — Blog Upgrade

> **Phase 1 is done** by the Node server (admin-only API, slugs with legacy redirect, drafts, delete dialog, TanStack Query). Phase 2 still applies, but implement its schema in `api.atomcchickens/migrations/` (SQLite) rather than Supabase, and its SEO items in the Node server.

**Goal:** A blog the owners will actually write in (rich content, drafts, image upload) that ranks and shares well.
**Phase:** 1 (fixes) → 2 (features). **Estimate:** ~1 day fixes, ~4–5 days features.
**Depends on:** roles and ImageKit signing from [GALLERY_PLAN](./GALLERY_PLAN.md) §1.

## Phase 1 — Fixes
1. **RLS:** replace the `blog_admins` / `auth.users` subqueries with `is_admin()` and drop public select on `blog_admins`.
2. **Slug as the source of truth:** generate `slug` from the title on create (de-duplicate with `-2`, `-3`). Route by `slug`, and fall back to the trailing UUID so old links keep working, redirecting to the canonical URL. Keep the slug stable on edit unless the admin ticks "update URL".
3. **Dead code:** remove the unused `editingPost` path in `Blog.tsx`, or add Edit to list cards. Replace `confirm()` with an `AlertDialog`.
4. **Data layer:** move to TanStack Query (`useBlogPosts`, `useBlogPost(slug)`) and drop the Realtime subscription on the public list (unnecessary socket for every visitor).

## Phase 2 — Features

### Schema
```sql
alter table blog_posts
  add column status text not null default 'published' check (status in ('draft','published')),
  add column published_at timestamptz,
  add column category text,          -- e.g. Breed Guides, Care & Health, Farm News, Shows & Awards
  add column tags text[] default '{}',
  add column reading_minutes int,
  add column seo_title text,
  add column seo_description text;
-- public read policy becomes: using (status = 'published' and published_at <= now() or is_admin())
create index on blog_posts (status, published_at desc);
```

### Authoring
- **Markdown editor** with live preview: write in a textarea or `@uiw/react-md-editor`, render with `react-markdown` + `remark-gfm` and **`rehype-sanitize`**. Existing plain-text posts render fine as Markdown.
- **Image upload** for the cover and inline images, reusing the gallery's signed ImageKit flow (folder `/atomcchickens/blog`), with an option to "also add to gallery".
- Draft / Publish / Schedule (`published_at` in the future).
- Admin "Drafts" tab on `/blog`.
- Auto-calculated reading time; editable excerpt and SEO fields.

### Reading experience
- Category chips + search (Postgres `ilike` first, `tsvector` full-text later) + pagination (9 per page).
- Post page: Tailwind `prose` typography, table of contents for long posts, reading time, category/tags, **related posts** (same category), **breed cross-links** (mention a breed → link card to `/breeds/:slug`), and a WhatsApp share button plus a "Enquire about this breed" CTA.
- Comments: **not** on the blog itself. Each post gets a "Discuss in the forum" link, which auto-creates a forum thread once the forum exists. This keeps one moderation surface.

### SEO / distribution
- Prerender `/blog/*` at build time, or add a Vercel Edge function that injects `og:` tags for crawlers, so WhatsApp/Facebook previews show the post image and title.
- `sitemap.xml` generated at build (static routes + breeds + published posts).
- `/rss.xml` feed.
- JSON-LD `BlogPosting` in `SEO.tsx` for article pages.

## Acceptance criteria
- [ ] A non-admin cannot insert or update via the API (RLS test with the anon key and a member JWT).
- [ ] Drafts are invisible to the public, including by direct URL.
- [ ] A post with headings, a list, a link and 2 inline images renders correctly, and `<script>` in content is stripped.
- [ ] A post link pasted into WhatsApp shows the post's own title and image.
- [ ] Old `/blog/title-<uuid>` links redirect to the new canonical slug.
