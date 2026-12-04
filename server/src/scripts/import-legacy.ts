/**
 * One-off import of blog posts exported from the old Supabase project.
 * Keeps the original ids and slugs so existing /blog/... links keep working.
 * Safe to re-run: posts that already exist (same id) are skipped.
 *
 *   npm run import-legacy                 (uses seed/legacy-blog-posts.json)
 *   npm run import-legacy -- path/to/file.json
 */
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "../config.ts";
import { openDb } from "../db.ts";

interface LegacyPost {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  image_url: string | null;
  is_featured: boolean;
  author_name: string;
  created_at: string;
  updated_at: string;
}

const file =
  process.argv[2] ?? fileURLToPath(new URL("../../seed/legacy-blog-posts.json", import.meta.url));
const posts = JSON.parse(readFileSync(file, "utf8")) as LegacyPost[];

mkdirSync(config.dataDir, { recursive: true });
const db = openDb(path.join(config.dataDir, "app.db"));
const insert = db.prepare(
  `INSERT OR IGNORE INTO blog_posts
     (id, slug, title, content, excerpt, image_url, is_featured, status, author_name, published_at, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?)`,
);
const iso = (s: string) => new Date(s).toISOString();

let imported = 0;
for (const p of posts) {
  const r = insert.run(
    p.id,
    p.slug,
    p.title,
    p.content,
    p.excerpt,
    p.image_url,
    p.is_featured ? 1 : 0,
    p.author_name,
    iso(p.created_at),
    iso(p.created_at),
    iso(p.updated_at),
  );
  imported += Number(r.changes);
}
db.close();
console.log(`Imported ${imported} of ${posts.length} posts (${posts.length - imported} already present).`);
