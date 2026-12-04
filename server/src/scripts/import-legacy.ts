/**
 * Manually import the blog posts exported from the old site. The server already
 * does this once on first start, so this is only needed after IMPORT_LEGACY_POSTS=false
 * or to load a different export. Safe to re-run: posts with existing ids are skipped.
 *
 *   npm run import-legacy                 (uses seed/legacy-blog-posts.json)
 *   npm run import-legacy -- path/to/file.json
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { importLegacyPosts, LEGACY_SEED } from "../bootstrap.ts";
import { config } from "../config.ts";
import { openDb } from "../db.ts";

mkdirSync(config.dataDir, { recursive: true });
const db = openDb(path.join(config.dataDir, "app.db"));
const { imported, total } = importLegacyPosts(db, process.argv[2] ?? LEGACY_SEED);
db.close();
console.log(`Imported ${imported} of ${total} posts (${total - imported} already present).`);
