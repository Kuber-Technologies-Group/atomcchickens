/**
 * Create an admin, or reset an existing admin's password.
 *
 *   npm run create-admin -- owner@example.com "Owner Name"
 *   docker compose exec app npm run create-admin -- owner@example.com "Owner Name"
 *
 * The password is read from ADMIN_PASSWORD if set, otherwise prompted for (hidden).
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { upsertAdmin } from "../auth.ts";
import { config } from "../config.ts";
import { openDb } from "../db.ts";

const [email, ...nameParts] = process.argv.slice(2);
const name = nameParts.join(" ").trim();
if (!email || !email.includes("@") || !name) {
  console.error('Usage: npm run create-admin -- <email> "<display name>"');
  process.exit(1);
}

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const rlAny = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    let muted = false;
    rlAny._writeToOutput = (s: string) => {
      if (!muted || s.includes("\n")) rlAny.output.write(muted ? "\n" : s);
    };
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
    muted = true;
  });
}

const password = process.env.ADMIN_PASSWORD ?? (await promptHidden("Password (min 10 characters): "));
if (password.length < 10) {
  console.error("Password must be at least 10 characters.");
  process.exit(1);
}

mkdirSync(config.dataDir, { recursive: true });
const db = openDb(path.join(config.dataDir, "app.db"));
const result = await upsertAdmin(db, email.trim(), name, password);
db.close();
console.log(result === "created" ? `Admin ${email} created.` : `Admin ${email} updated (password reset, sessions cleared).`);
