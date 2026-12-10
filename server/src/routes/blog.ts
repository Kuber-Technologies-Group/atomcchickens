import { randomUUID } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { requireAdmin } from "../auth.ts";
import type { RouteContext } from "../app.ts";
import { type DB, nowIso, transaction } from "../db.ts";

interface PostRow {
  id: string;
  slug: string;
  title: string;
  content: string;
  excerpt: string | null;
  image_url: string | null;
  is_featured: number;
  status: "draft" | "published";
  author_name: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

const toPost = (r: PostRow) => ({ ...r, is_featured: r.is_featured === 1 });

const ImageUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => /^https?:\/\//.test(v) || v.startsWith("/"), "must be a URL or a site path")
  .nullable();

const PostBody = z.object({
  title: z.string().trim().min(3).max(200),
  content: z.string().trim().min(1).max(100_000),
  excerpt: z.string().trim().max(500).nullable().optional(),
  image_url: ImageUrl.optional(),
  is_featured: z.boolean().optional(),
  status: z.enum(["draft", "published"]).optional(),
});

const ListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const UUID_TAIL = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function slugify(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return slug || "post";
}

function uniqueSlug(db: DB, base: string): string {
  const taken = db.prepare("SELECT 1 FROM blog_posts WHERE slug = ?");
  if (!taken.get(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.get(candidate)) return candidate;
  }
}

export function makeExcerpt(content: string, length = 200): string {
  const plain = content.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return plain.length > length ? plain.slice(0, length).trimEnd() + "…" : plain;
}

/** Public readers only see published posts whose publish time has passed. */
const visibility = (isAdmin: boolean) =>
  isAdmin ? "1 = 1" : "status = 'published' AND published_at IS NOT NULL AND published_at <= ?";

export const blogRoutes =
  ({ db }: RouteContext): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async (request) => {
      const { limit, offset } = ListQuery.parse(request.query);
      const isAdmin = !!request.admin;
      const params = isAdmin ? [] : [nowIso()];
      const where = visibility(isAdmin);
      const posts = db
        .prepare(
          `SELECT * FROM blog_posts WHERE ${where}
           ORDER BY COALESCE(published_at, created_at) DESC LIMIT ? OFFSET ?`,
        )
        .all(...params, limit, offset) as unknown as PostRow[];
      const { total } = db.prepare(`SELECT COUNT(*) AS total FROM blog_posts WHERE ${where}`).get(...params) as {
        total: number;
      };
      return { posts: posts.map(toPost), total };
    });

    app.get<{ Params: { slug: string } }>("/:slug", async (request, reply) => {
      const { slug } = request.params;
      const isAdmin = !!request.admin;
      const params = isAdmin ? [] : [nowIso()];
      const where = visibility(isAdmin);

      let row = db.prepare(`SELECT * FROM blog_posts WHERE slug = ? AND ${where}`).get(slug, ...params) as
        | PostRow
        | undefined;
      // Legacy links: /blog/<anything>-<uuid> still resolve by id.
      const legacyId = !row ? slug.match(UUID_TAIL)?.[1] : undefined;
      if (legacyId) {
        row = db.prepare(`SELECT * FROM blog_posts WHERE id = ? AND ${where}`).get(legacyId.toLowerCase(), ...params) as
          | PostRow
          | undefined;
      }
      if (!row) return reply.code(404).send({ error: "Post not found." });
      return { post: toPost(row) };
    });

    app.post("/", { preHandler: requireAdmin }, async (request, reply) => {
      const body = PostBody.parse(request.body);
      const id = randomUUID();
      const now = nowIso();
      const status = body.status ?? "published";

      const post = transaction(db, () => {
        if (body.is_featured) db.prepare("UPDATE blog_posts SET is_featured = 0").run();
        db.prepare(
          `INSERT INTO blog_posts
             (id, slug, title, content, excerpt, image_url, is_featured, status, author_name, published_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          id,
          uniqueSlug(db, slugify(body.title)),
          body.title,
          body.content,
          body.excerpt || makeExcerpt(body.content),
          body.image_url ?? null,
          body.is_featured ? 1 : 0,
          status,
          request.admin!.name,
          status === "published" ? now : null,
          now,
          now,
        );
        return db.prepare("SELECT * FROM blog_posts WHERE id = ?").get(id) as unknown as PostRow;
      });
      return reply.code(201).send({ post: toPost(post) });
    });

    app.patch<{ Params: { id: string } }>("/:id", { preHandler: requireAdmin }, async (request, reply) => {
      const body = PostBody.partial().parse(request.body);
      const existing = db.prepare("SELECT * FROM blog_posts WHERE id = ?").get(request.params.id) as
        | PostRow
        | undefined;
      if (!existing) return reply.code(404).send({ error: "Post not found." });

      const next = {
        title: body.title ?? existing.title,
        content: body.content ?? existing.content,
        image_url: body.image_url !== undefined ? body.image_url : existing.image_url,
        is_featured: body.is_featured !== undefined ? body.is_featured : existing.is_featured === 1,
        status: body.status ?? existing.status,
      };
      const excerpt =
        body.excerpt !== undefined
          ? body.excerpt || makeExcerpt(next.content)
          : body.content !== undefined
            ? makeExcerpt(next.content)
            : existing.excerpt;
      const publishedAt =
        next.status === "published" ? (existing.published_at ?? nowIso()) : existing.published_at;

      // The slug is kept on edit so shared links never break.
      const post = transaction(db, () => {
        if (next.is_featured && existing.is_featured !== 1) {
          db.prepare("UPDATE blog_posts SET is_featured = 0").run();
        }
        db.prepare(
          `UPDATE blog_posts SET title = ?, content = ?, excerpt = ?, image_url = ?, is_featured = ?,
             status = ?, published_at = ?, updated_at = ? WHERE id = ?`,
        ).run(
          next.title,
          next.content,
          excerpt,
          next.image_url,
          next.is_featured ? 1 : 0,
          next.status,
          publishedAt,
          nowIso(),
          existing.id,
        );
        return db.prepare("SELECT * FROM blog_posts WHERE id = ?").get(existing.id) as unknown as PostRow;
      });
      return { post: toPost(post) };
    });

    app.delete<{ Params: { id: string } }>("/:id", { preHandler: requireAdmin }, async (request, reply) => {
      const result = db.prepare("DELETE FROM blog_posts WHERE id = ?").run(request.params.id);
      if (result.changes === 0) return reply.code(404).send({ error: "Post not found." });
      return reply.code(204).send();
    });
  };
