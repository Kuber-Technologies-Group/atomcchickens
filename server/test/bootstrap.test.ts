import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { bootstrap } from "../src/bootstrap.ts";
import { openDb } from "../src/db.ts";

const silent = { info: () => {}, warn: () => {} };
const count = (db: ReturnType<typeof openDb>, table: string) =>
  (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), "atomc-boot-"));
  return { dir, db: openDb(":memory:"), done: () => rmSync(dir, { recursive: true, force: true }) };
}

test("creates the first admin from env and imports legacy posts once", async () => {
  const { dir, db, done } = setup();
  await bootstrap(db, dir, { ADMIN_EMAIL: "owner@atomc.test", ADMIN_PASSWORD: "long-enough-pass", ADMIN_NAME: "Owner" }, silent);
  assert.equal(count(db, "admins"), 1);
  assert.equal(count(db, "blog_posts"), 3);
  assert.ok(existsSync(path.join(dir, ".legacy-posts-imported")));

  // Deleted posts don't come back on the next start.
  db.prepare("DELETE FROM blog_posts").run();
  await bootstrap(db, dir, {}, silent);
  assert.equal(count(db, "blog_posts"), 0);
  done();
});

test("never resets an existing admin from env", async () => {
  const { dir, db, done } = setup();
  await bootstrap(db, dir, { ADMIN_EMAIL: "owner@atomc.test", ADMIN_PASSWORD: "first-password-1" }, silent);
  const before = db.prepare("SELECT password_hash FROM admins").get() as { password_hash: string };
  await bootstrap(db, dir, { ADMIN_EMAIL: "owner@atomc.test", ADMIN_PASSWORD: "second-password-2" }, silent);
  const after = db.prepare("SELECT password_hash FROM admins").get() as { password_hash: string };
  assert.equal(after.password_hash, before.password_hash);
  done();
});

test("rejects a short bootstrap password and respects IMPORT_LEGACY_POSTS=false", async () => {
  const { dir, db, done } = setup();
  await bootstrap(db, dir, { ADMIN_EMAIL: "owner@atomc.test", ADMIN_PASSWORD: "short", IMPORT_LEGACY_POSTS: "false" }, silent);
  assert.equal(count(db, "admins"), 0);
  assert.equal(count(db, "blog_posts"), 0);
  done();
});
