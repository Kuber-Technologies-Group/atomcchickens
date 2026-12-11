# Blog — current state

**Status:** Working, served by the Node API (`api.atomcchickens/src/routes/blog.ts`).

## Features
- Public list at `/blog` (featured post first) and post pages at `/blog/:slug`.
- Admins (logged in at `/admin/login`) can:
  - **create** a post: title, plain-text content, optional cover image (upload or URL), "featured" flag;
  - **save as draft**, **publish**, or **unpublish** an existing post (drafts are visible only to admins, and are marked);
  - **edit**: the slug never changes, so shared links keep working;
  - **delete**: confirmation dialog, permanent.
- Slugs are generated from the title and de-duplicated (`-2`, `-3`). Old `title-<uuid>` links from the previous site still work: the server resolves them by id and the page switches to the canonical URL.
- Only one post can be featured at a time.
- Excerpts are generated from the first 200 characters.
- Content is rendered as plain text (`whitespace-pre-line`), so there is no XSS risk.

## Files
| Piece | File |
|---|---|
| API | `api.atomcchickens/src/routes/blog.ts` |
| Hooks | `src/hooks/useBlog.ts` (`useBlogPosts`, `useBlogPost`, `useSaveBlogPost`, `useDeleteBlogPost`) |
| Pages | `src/pages/Blog.tsx`, `src/pages/BlogPost.tsx` |
| Components | `src/components/blog/*` |

## Still to do
See [plans/BLOG_PLAN.md](../plans/BLOG_PLAN.md), Phase 2:
- Markdown/rich content
- Categories, search and pagination UI
- Scheduled publishing
- Related posts
- Sitemap and RSS
- Share previews: WhatsApp/Facebook don't run JavaScript, so per-post `og:` tags need server-side injection. This is now easy to add in the Node server.
- One imported post uses an expired Facebook CDN image URL as its cover; replace it by editing the post and uploading the image.
