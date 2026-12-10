# Plan — Functional Gallery

> **Superseded in part.** This plan targeted Supabase + ImageKit. The Node server ([NODE_SERVER_PLAN](./NODE_SERVER_PLAN.md)) now delivers §2–§3 except drag-and-drop, bulk actions and the breed/homepage cross-links. §1 (RLS, Edge Functions) no longer applies.

**Goal:** Admins can upload, edit, reorder, feature and delete photos from the site. Visitors get a fast, shareable, mobile-friendly gallery.
**Phase:** 1 (first priority). **Estimate:** ~3–4 days.

## 1. Foundation (blocking)

### 1.1 Roles: shared with blog and forum
Migration `2026xxxx_roles.sql`:
```sql
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text,
  role text not null default 'member' check (role in ('member','moderator','admin')),
  created_at timestamptz not null default now()
);
-- auto-create profile on signup (trigger on auth.users) using raw_user_meta_data->>'display_name'

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;
```
- Backfill: set `role='admin'` for the user(s) currently in `blog_admins`.
- `AuthContext`: read `profiles.role` instead of `blog_admins`, and expose `role`, `isAdmin` and `isModerator`.
- Later: drop `blog_admins` once blog policies use `is_admin()`.

### 1.2 Version the `gallery_photos` table
Migration capturing the live table, plus:
```sql
alter table gallery_photos
  add column is_featured boolean not null default false,
  add column alt_text text,
  add column taken_at date,
  add column breed_id uuid references chicken_breeds(id) on delete set null,
  add constraint gallery_category_chk check (category in ('Birds','Awards','Farm','Chicks','Eggs','Events'));

alter table gallery_photos enable row level security;
create policy "public read"  on gallery_photos for select using (true);
create policy "admin insert" on gallery_photos for insert with check (is_admin());
create policy "admin update" on gallery_photos for update using (is_admin());
create policy "admin delete" on gallery_photos for delete using (is_admin());
```
Use `create table if not exists` / `add column if not exists` so the migration is safe against the existing live table. Regenerate `src/integrations/supabase/types.ts`.

### 1.3 Signed ImageKit uploads
- Supabase Edge Function `imagekit-auth`:
  - Verify the caller's JWT and check `is_admin()`; return 403 otherwise.
  - Return `{ token, expire, signature }`, where `signature = HMAC-SHA1(privateKey, token + expire)`. Use a random UUID for `token` and now + 30 min for `expire`.
  - Secret: `IMAGEKIT_PRIVATE_KEY` via `supabase secrets set`. Never put it in `.env`.
- Edge Function `imagekit-delete`: admin-only, deletes the file by `fileId` (`storage_path`) when a photo is deleted.
- `GalleryUploadPanel`: call `supabase.functions.invoke('imagekit-auth')` per file (each token is single-use) and send the real values.

## 2. Admin management
- Per-photo admin menu (in grid hover and lightbox): **Edit** (title, caption, alt text, category, breed, featured), **Delete** (AlertDialog confirm; deletes the DB row, then the ImageKit file), **Set as featured**.
- **Reorder:** "Manage" mode with drag-and-drop (`@dnd-kit/sortable`), saving `sort_order` in one batch update.
- **Bulk:** multi-select to change category or delete.
- Upload hardening: compress client-side to max 2400px long edge, ~0.8 quality (`browser-image-compression`); reject files over 20 MB; accept JPEG/PNG/WEBP/HEIC only.

## 3. Visitor experience
- **Thumbnails via ImageKit transforms:** a `ikUrl(url, {w, q})` helper. Grid uses `tr=w-600,q-75,f-auto` with `srcset` 400/600/900. Lightbox uses `w-1600`. The download link uses the original.
- **No layout shift:** set `aspect-ratio: width/height` on each tile.
- **Pagination:** TanStack `useInfiniteQuery`, 24 per page, with an IntersectionObserver sentinel. Category filtering moves server-side, and counts come from a `group by` RPC or a view.
- **Deep links:** `/gallery?cat=Awards&photo=<id>` syncs filter and lightbox to the URL, so the Share button copies the link.
- **Lightbox:** swipe (pointer events), "n / total" counter instead of dots, preload prev/next, `role="dialog"` + focus trap (or rebuild on shadcn `Dialog`).
- **Cross-linking:** a "Photos of this breed" strip on `BreedDetail` (filter by `breed_id`) and a "Featured photos" strip on the homepage.
- Replace the spinner with skeleton tiles.

## 4. Acceptance criteria
- [ ] Admin uploads 10 phone photos and all appear with thumbnails in under 2 s on 4G.
- [ ] A non-admin signed-in user gets 403 from `imagekit-auth`, and RLS rejects direct inserts.
- [ ] Edit, delete (DB row + ImageKit file), reorder and feature all persist after reload.
- [ ] A shared `?photo=` link opens the right photo.
- [ ] Lighthouse mobile performance ≥ 85 on `/gallery` with 50+ photos.
- [ ] Keyboard-only: open, navigate and close the lightbox, with focus returning to the tile.

## Files touched
`supabase/migrations/*`, `supabase/functions/imagekit-auth/`, `supabase/functions/imagekit-delete/`, `src/contexts/AuthContext.tsx`, `src/hooks/useGallery.ts`, `src/components/gallery/*`, `src/lib/imagekit.ts` (new), `src/pages/Gallery.tsx`, `src/pages/BreedDetail.tsx`, `src/pages/Index.tsx`.
