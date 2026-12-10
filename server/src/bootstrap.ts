/**
 * First-start setup, so the container can be deployed on hosts that give no
 * shell access (most hosting portals):
 *
 *  - ADMIN_EMAIL + ADMIN_PASSWORD (+ ADMIN_NAME): create the first admin when none exists.
 *    Ignored once any admin exists, so it can never silently reset a password.
 *  - The 3 posts from the old site are imported once, on the very first start,
 *    unless IMPORT_LEGACY_POSTS=false. A marker file stops them coming back
 *    if they're deleted later.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { upsertAdmin } from "./auth.ts";
import type { DB } from "./db.ts";

export const LEGACY_SEED = fileURLToPath(new URL("../seed/legacy-blog-posts.json", import.meta.url));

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

/** Inserts posts exported from the old site, keeping ids and slugs. Existing ids are skipped. */
export function importLegacyPosts(db: DB, file = LEGACY_SEED): { imported: number; total: number } {
  const posts = JSON.parse(readFileSync(file, "utf8")) as LegacyPost[];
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
  return { imported, total: posts.length };
}

interface Logger {
  info: (msg: string) => void;
  warn: (msg: string) => void;
}

export async function bootstrap(db: DB, dataDir: string, env: NodeJS.ProcessEnv, log: Logger) {
  const { count } = db.prepare("SELECT COUNT(*) AS count FROM admins").get() as { count: number };
  const email = env.ADMIN_EMAIL?.trim();
  const password = env.ADMIN_PASSWORD;

  if (count === 0 && email && password) {
    if (password.length < 10) {
      log.warn("ADMIN_PASSWORD must be at least 10 characters. No admin was created.");
    } else {
      await upsertAdmin(db, email, env.ADMIN_NAME?.trim() || "Admin", password);
      log.info(`Created admin ${email} from ADMIN_EMAIL/ADMIN_PASSWORD. You can now remove ADMIN_PASSWORD from the environment.`);
    }
  } else if (count > 0 && password) {
    log.warn("ADMIN_PASSWORD is set but an admin already exists, so it was ignored. Remove it from the environment.");
  } else if (count === 0) {
    log.warn(
      'No admin account exists yet. Set ADMIN_EMAIL and ADMIN_PASSWORD and restart, or run: npm run create-admin -- <email> "<name>"',
    );
  }

  const marker = path.join(dataDir, ".legacy-posts-imported");
  if (env.IMPORT_LEGACY_POSTS !== "false" && !existsSync(marker)) {
    const { n } = db.prepare("SELECT COUNT(*) AS n FROM blog_posts").get() as { n: number };
    if (n === 0 && existsSync(LEGACY_SEED)) {
      const { imported } = importLegacyPosts(db);
      log.info(`Imported ${imported} blog posts from the old site.`);
    }
    writeFileSync(marker, new Date().toISOString());
  }
}
