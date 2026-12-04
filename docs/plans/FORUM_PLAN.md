# Plan — Community Forum

> **Parked.** Written for Supabase (Auth, RLS, Realtime), which has been removed. The product scope, categories, moderation and spam rules still hold. The data model and access rules need re-planning for the Node server, which also needs public member accounts.

**Goal:** A place where Atomc customers and Zimbabwean poultry keepers ask questions, share their birds and get answers. This builds trust and repeat buyers, and gives the blog a home for discussion.
**Phase:** 3 (after the gallery and blog work, because it reuses roles, image upload and the Markdown renderer). **Estimate:** MVP ~6–8 days, v2 ~5 days.

## Build vs. buy

| Option | Pros | Cons |
|---|---|---|
| **Custom on Supabase (recommended)** | Same login as the site, same look, data owned, no extra cost, cross-links with breeds and blog | We own moderation tooling and spam defence |
| Discourse (hosted) | Mature moderation, email digests | ~$50+/month hosted, separate login (SSO is extra work), different look |
| WhatsApp/Facebook group | Zero build, where users already are | Not searchable, no SEO, owned by Meta, no link to the site |

The audience is small to medium and mobile-first, and the stack already has Supabase Auth, RLS and Realtime, so building it ourselves is the right call. Keep the MVP small.

## MVP scope
- Categories (seeded): **Breed Talk**, **Health & Disease**, **Incubation & Brooding**, **Feed & Housing**, **Show Your Flock**, **Buy / Sell / Swap** *(admin-moderated)*, **Site Announcements** *(admin-only posting)*.
- Threads: title, Markdown body, up to 4 images, optional linked breed.
- Replies: flat (not nested), Markdown, 1–2 images, quoting.
- Reactions: "helpful" only. The thread author or a moderator can mark one reply as **Accepted answer**.
- Profiles: display name, avatar, location (town), join date, post count, and a "Verified Atomc customer" badge set by an admin.
- Moderation: report post → queue; moderators can hide, lock, pin or delete, and ban a user (sets `profiles.banned_until`).
- Notifications: in-app bell for replies to your thread. Email digest is v2.
- Search: title + body full-text (`tsvector`).

### Out of scope for MVP
DMs, nested replies, polls, rich user reputation, email reply-by-mail, push notifications.

## Routes
| Path | Page |
|---|---|
| `/forum` | Category list with thread/reply counts and latest activity |
| `/forum/c/:category` | Threads in a category (pinned first, then by `last_activity_at`) |
| `/forum/t/:slug` | Thread + replies + reply box |
| `/forum/new?c=` | New thread |
| `/forum/u/:id` | Public profile and that user's threads |
| `/forum/mod` | Moderator queue (reports, hidden posts) |

Add **Forum** to `Navigation.tsx`. A "Discuss" link from blog posts opens or creates the matching thread.

## Data model
```sql
-- profiles (from GALLERY_PLAN §1.1) + forum fields
alter table profiles add column location text, add column is_verified_customer boolean default false,
  add column banned_until timestamptz;

create table forum_categories (
  id uuid pk default gen_random_uuid(), slug text unique not null, name text not null,
  description text, sort_order int default 0, admin_only_post boolean default false
);
create table forum_threads (
  id uuid pk default gen_random_uuid(), category_id uuid references forum_categories not null,
  author_id uuid references profiles not null, title text not null check (char_length(title) between 5 and 140),
  slug text unique not null, body text not null, image_urls text[] default '{}',
  breed_id uuid references chicken_breeds, blog_post_id uuid references blog_posts,
  is_pinned bool default false, is_locked bool default false, is_hidden bool default false,
  accepted_reply_id uuid, reply_count int default 0, last_activity_at timestamptz default now(),
  search tsvector generated always as (to_tsvector('english', title || ' ' || body)) stored,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create table forum_replies (
  id uuid pk default gen_random_uuid(), thread_id uuid references forum_threads on delete cascade,
  author_id uuid references profiles not null, body text not null, image_urls text[] default '{}',
  is_hidden bool default false, created_at timestamptz default now(), updated_at timestamptz default now()
);
create table forum_reactions (reply_id uuid references forum_replies on delete cascade,
  user_id uuid references profiles, primary key (reply_id, user_id));
create table forum_reports (id uuid pk default gen_random_uuid(), reporter_id uuid references profiles,
  thread_id uuid, reply_id uuid, reason text, status text default 'open', created_at timestamptz default now());
create table notifications (id uuid pk default gen_random_uuid(), user_id uuid references profiles,
  kind text, thread_id uuid, reply_id uuid, read_at timestamptz, created_at timestamptz default now());
```
Triggers update `reply_count` and `last_activity_at` and insert notifications on reply.

### RLS rules (summary)
| Table | Select | Insert | Update | Delete |
|---|---|---|---|---|
| threads / replies | `not is_hidden or is_moderator() or author_id = auth.uid()` | signed-in, not banned, category not `admin_only_post` (unless admin), thread not locked (replies) | author within 30 min (body only) or moderator | moderator |
| reactions | public | self | — | self |
| reports | moderator | signed-in | moderator | — |
| notifications | self | trigger only | self (`read_at`) | self |

Add an `is_moderator()` helper (`role in ('moderator','admin')`) beside `is_admin()`.

## Spam & safety
- Require email confirmation before posting (Supabase Auth setting).
- Rate limits enforced in an insert trigger: ≤ 5 threads/day and ≤ 30 replies/day per user; new accounts (< 24 h) limited to 2 threads.
- Cloudflare Turnstile on signup (free, privacy-friendly).
- Auto-hide content after 3 reports, pending moderator review.
- Buy/Sell posts need moderator approval (`is_hidden = true` until approved), and a pinned rule notes that Atomc is not responsible for third-party sales.
- Short community guidelines page at `/forum/guidelines`, linked from the new-thread form.
- Image uploads go through a separate member-level Edge Function (`imagekit-auth-member`) with tighter limits (size, count, folder `/atomcchickens/forum/<user>`).

## Phased delivery
1. **F1 — Read-only skeleton:** schema, seed categories, list/thread pages and SSR-friendly slugs (prerender or edge OG for thread pages).
2. **F2 — Posting:** new thread, reply, Markdown + sanitize, edit window, image upload.
3. **F3 — Moderation:** reports, mod queue, pin/lock/hide, bans, rate limits.
4. **F4 — Engagement:** helpful reactions, accepted answer, notifications bell, profile pages, verified-customer badge, blog "Discuss" integration.
5. **v2:** email digests (Supabase Edge Function + Resend), full-text search UI, WhatsApp share of threads, a monthly "Show Your Flock" feature on the homepage.

## Acceptance criteria (MVP)
- [ ] A new user signs up, confirms email and posts a thread with a photo in under 2 minutes on mobile.
- [ ] A banned or unconfirmed user cannot post (API-level RLS test).
- [ ] A moderator hides a post and it disappears for everyone except moderators and the author.
- [ ] A thread URL shared on WhatsApp shows the thread title.
- [ ] Rate limits trigger at the configured thresholds.

## Open questions for the owners
1. Should Buy/Sell be allowed at all, or only Atomc's own stock?
2. Who will moderate day to day, and how many moderators?
3. Is the forum public to read (good for SEO), or members-only?
4. English only, or also Shona/Ndebele categories?
