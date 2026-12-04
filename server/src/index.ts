import { mkdirSync } from "node:fs";
import path from "node:path";
import { buildApp } from "./app.ts";
import { config } from "./config.ts";
import { openDb } from "./db.ts";

mkdirSync(config.dataDir, { recursive: true });
const db = openDb(path.join(config.dataDir, "app.db"));

const app = await buildApp({
  db,
  uploadsDir: path.join(config.dataDir, "uploads"),
  staticDir: config.staticDir,
  trustProxy: config.trustProxy,
  secureCookies: config.secureCookies,
  maxUploadBytes: config.maxUploadBytes,
  logger: true,
});

const { count } = db.prepare("SELECT COUNT(*) AS count FROM admins").get() as { count: number };
if (count === 0) {
  app.log.warn("No admin account exists yet. Create one with: npm run create-admin -- <email> \"<name>\"");
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    db.close();
    process.exit(0);
  });
}

await app.listen({ port: config.port, host: config.host });
