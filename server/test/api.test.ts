import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { buildApp } from "../src/app.ts";
import { upsertAdmin } from "../src/auth.ts";
import { openDb } from "../src/db.ts";

const EMAIL = "admin@example.test";
const PASSWORD = "correct horse battery";

let app: Awaited<ReturnType<typeof buildApp>>;
let uploadsDir: string;
let tmp: string;
let cookie = "";

before(async () => {
  tmp = mkdtempSync(path.join(tmpdir(), "atomc-test-"));
  uploadsDir = path.join(tmp, "uploads");
  const db = openDb(":memory:");
  await upsertAdmin(db, EMAIL, "Test Admin", PASSWORD);
  app = await buildApp({ db, uploadsDir });
});

after(async () => {
  await app.close();
  rmSync(tmp, { recursive: true, force: true });
});

const asAdmin = () => ({ cookie });

async function testImage(withGps = false) {
  let img = sharp({ create: { width: 1200, height: 900, channels: 3, background: "#c97b3c" } }).jpeg();
  if (withGps) img = img.withExif({ IFD0: { Copyright: "secret-marker" }, IFD3: { GPSLatitudeRef: "S" } });
  return img.toBuffer();
}

function form(fields: Record<string, string>, file?: Buffer) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (file) fd.append("file", new Blob([new Uint8Array(file)], { type: "image/jpeg" }), "photo.jpg");
  return fd;
}

describe("health", () => {
  test("reports ok", async () => {
    const res = await app.inject({ method: "GET", url: "/api/health" });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.json(), { ok: true });
  });
});

describe("auth", () => {
  test("rejects a wrong password", async () => {
    const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: EMAIL, password: "nope" } });
    assert.equal(res.statusCode, 401);
  });

  test("rejects an unknown email with the same message", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "who@example.test", password: PASSWORD },
    });
    assert.equal(res.statusCode, 401);
    assert.equal(res.json().error, "Incorrect email or password.");
  });

  test("logs in and sets an httpOnly SameSite=Strict cookie", async () => {
    const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: EMAIL, password: PASSWORD } });
    assert.equal(res.statusCode, 200);
    const setCookie = String(res.headers["set-cookie"]);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    cookie = setCookie.split(";")[0];
  });

  test("/me returns the admin when logged in and null otherwise", async () => {
    const me = await app.inject({ method: "GET", url: "/api/auth/me", headers: asAdmin() });
    assert.equal(me.json().admin.email, EMAIL);
    const anon = await app.inject({ method: "GET", url: "/api/auth/me" });
    assert.equal(anon.json().admin, null);
  });

  test("blocks cross-site writes", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/blog",
      headers: { ...asAdmin(), origin: "https://evil.example", host: "atomc.test" },
      payload: { title: "Hello there", content: "x" },
    });
    assert.equal(res.statusCode, 403);
  });

  test("allows same-origin writes", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: "http://atomc.test", host: "atomc.test" },
      payload: { email: EMAIL, password: "wrong" },
    });
    assert.equal(res.statusCode, 401, "should reach the handler, not the CSRF guard");
  });

  test("behind a trusted proxy, X-Forwarded-Host is used for the origin check", async () => {
    const proxied = await buildApp({ db: openDb(":memory:"), uploadsDir, trustProxy: true });
    const res = await proxied.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: "https://www.atomc.test", host: "app:3000", "x-forwarded-host": "www.atomc.test" },
      payload: { email: EMAIL, password: "wrong" },
    });
    await proxied.close();
    assert.equal(res.statusCode, 401);
  });
});

describe("blog", () => {
  let postId = "";
  let postSlug = "";

  test("anonymous users cannot create posts", async () => {
    const res = await app.inject({ method: "POST", url: "/api/blog", payload: { title: "Hello there", content: "x" } });
    assert.equal(res.statusCode, 401);
  });

  test("validates input", async () => {
    const res = await app.inject({ method: "POST", url: "/api/blog", headers: asAdmin(), payload: { title: "", content: "" } });
    assert.equal(res.statusCode, 400);
  });

  test("creates a post with a clean slug and auto excerpt", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/blog",
      headers: asAdmin(),
      payload: { title: "Brooding Chicks: A Guide!", content: "Keep them warm.\n\nAnd dry.", is_featured: true },
    });
    assert.equal(res.statusCode, 201);
    const { post } = res.json();
    assert.equal(post.slug, "brooding-chicks-a-guide");
    assert.equal(post.excerpt, "Keep them warm. And dry.");
    assert.equal(post.author_name, "Test Admin");
    assert.equal(post.is_featured, true);
    postId = post.id;
    postSlug = post.slug;
  });

  test("de-duplicates slugs", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/blog",
      headers: asAdmin(),
      payload: { title: "Brooding chicks — a guide", content: "Second.", is_featured: true },
    });
    assert.equal(res.json().post.slug, "brooding-chicks-a-guide-2");
    // Only one featured post at a time.
    const first = await app.inject({ method: "GET", url: `/api/blog/${postSlug}` });
    assert.equal(first.json().post.is_featured, false);
  });

  test("drafts are hidden from the public but visible to admins", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/blog",
      headers: asAdmin(),
      payload: { title: "Secret draft", content: "WIP", status: "draft" },
    });
    const { slug } = created.json().post;
    assert.equal((await app.inject({ method: "GET", url: `/api/blog/${slug}` })).statusCode, 404);
    assert.equal((await app.inject({ method: "GET", url: `/api/blog/${slug}`, headers: asAdmin() })).statusCode, 200);

    const publicList = (await app.inject({ method: "GET", url: "/api/blog" })).json();
    assert.equal(publicList.total, 2);
    assert.ok(!publicList.posts.some((p: { slug: string }) => p.slug === slug));
    const adminList = (await app.inject({ method: "GET", url: "/api/blog", headers: asAdmin() })).json();
    assert.equal(adminList.total, 3);
  });

  test("legacy title-<uuid> links resolve by id", async () => {
    const res = await app.inject({ method: "GET", url: `/api/blog/some-old-title-${postId}` });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().post.slug, postSlug);
  });

  test("editing keeps the slug", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/blog/${postId}`,
      headers: asAdmin(),
      payload: { title: "A completely new title" },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().post.title, "A completely new title");
    assert.equal(res.json().post.slug, postSlug);
  });

  test("deletes a post", async () => {
    assert.equal((await app.inject({ method: "DELETE", url: `/api/blog/${postId}` })).statusCode, 401);
    assert.equal((await app.inject({ method: "DELETE", url: `/api/blog/${postId}`, headers: asAdmin() })).statusCode, 204);
    assert.equal((await app.inject({ method: "GET", url: `/api/blog/${postSlug}` })).statusCode, 404);
  });
});

describe("gallery", () => {
  const ids: string[] = [];

  test("anonymous users cannot upload", async () => {
    const res = await app.inject({ method: "POST", url: "/api/gallery", body: form({ category: "Birds" }, await testImage()) });
    assert.equal(res.statusCode, 401);
  });

  test("rejects files that aren't images", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/gallery",
      headers: asAdmin(),
      body: form({ category: "Birds" }, Buffer.from("definitely not an image")),
    });
    assert.equal(res.statusCode, 400);
  });

  test("uploads, resizes and strips metadata", async () => {
    const input = await testImage(true);
    assert.ok((await sharp(input).metadata()).exif, "test image should start with EXIF");
    const res = await app.inject({
      method: "POST",
      url: "/api/gallery",
      headers: asAdmin(),
      body: form({ category: "Awards", title: "ZITF 2025", caption: "Champion" }, input),
    });
    assert.equal(res.statusCode, 201, res.body);
    const { photo } = res.json();
    assert.equal(photo.width, 1200);
    assert.equal(photo.height, 900);
    assert.match(photo.urls.small, /^\/uploads\/[0-9a-f-]{36}-400\.webp$/);
    ids.push(photo.id);

    const files = readdirSync(uploadsDir);
    assert.equal(files.length, 4);
    const full = path.join(uploadsDir, files.find((f) => f.endsWith("-full.jpg"))!);
    const meta = await sharp(full).metadata();
    assert.equal(meta.exif, undefined, "EXIF must be stripped");

    const small = await sharp(path.join(uploadsDir, files.find((f) => f.endsWith("-400.webp"))!)).metadata();
    assert.equal(small.width, 400);

    const served = await app.inject({ method: "GET", url: photo.urls.small });
    assert.equal(served.statusCode, 200);
    assert.match(String(served.headers["cache-control"]), /immutable/);
  });

  test("lists photos newest-first with category counts", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/gallery",
      headers: asAdmin(),
      body: form({ category: "Birds" }, await testImage()),
    });
    ids.push(res.json().photo.id);

    const list = (await app.inject({ method: "GET", url: "/api/gallery" })).json();
    assert.equal(list.total, 2);
    assert.deepEqual(list.counts, { Awards: 1, Birds: 1 });
    assert.equal(list.photos[0].id, ids[1]);

    const birds = (await app.inject({ method: "GET", url: "/api/gallery?category=Birds" })).json();
    assert.equal(birds.total, 1);

    const single = await app.inject({ method: "GET", url: `/api/gallery/${ids[0]}` });
    assert.equal(single.json().photo.title, "ZITF 2025");
    assert.equal((await app.inject({ method: "GET", url: "/api/gallery/nope" })).statusCode, 404);
  });

  test("edits and reorders", async () => {
    const patched = await app.inject({
      method: "PATCH",
      url: `/api/gallery/${ids[0]}`,
      headers: asAdmin(),
      payload: { caption: "Best in show", category: "Birds" },
    });
    assert.equal(patched.json().photo.caption, "Best in show");
    assert.equal(patched.json().photo.title, "ZITF 2025");

    await app.inject({ method: "POST", url: `/api/gallery/${ids[0]}/move`, headers: asAdmin(), payload: { direction: "first" } });
    const list = (await app.inject({ method: "GET", url: "/api/gallery" })).json();
    assert.equal(list.photos[0].id, ids[0]);
  });

  test("deletes the row and the files", async () => {
    for (const id of ids) {
      assert.equal((await app.inject({ method: "DELETE", url: `/api/gallery/${id}`, headers: asAdmin() })).statusCode, 204);
    }
    assert.equal(readdirSync(uploadsDir).length, 0);
  });
});

describe("logout", () => {
  test("ends the session", async () => {
    assert.equal((await app.inject({ method: "POST", url: "/api/auth/logout", headers: asAdmin() })).statusCode, 204);
    const me = await app.inject({ method: "GET", url: "/api/auth/me", headers: asAdmin() });
    assert.equal(me.json().admin, null);
  });
});

describe("site on another domain (CORS_ORIGINS)", () => {
  const SITE = "https://www.atomc.test";
  let cross: Awaited<ReturnType<typeof buildApp>>;

  before(async () => {
    const db = openDb(":memory:");
    await upsertAdmin(db, EMAIL, "Test Admin", PASSWORD);
    cross = await buildApp({ db, uploadsDir, corsOrigins: [SITE], secureCookies: true, cookieSameSite: "none" });
  });
  after(() => cross.close());

  test("answers the preflight for a listed site", async () => {
    const res = await cross.inject({
      method: "OPTIONS",
      url: "/api/auth/login",
      headers: { origin: SITE, host: "api.atomc.test", "access-control-request-method": "POST" },
    });
    assert.equal(res.statusCode, 204);
    assert.equal(res.headers["access-control-allow-origin"], SITE);
    assert.equal(res.headers["access-control-allow-credentials"], "true");
    assert.match(String(res.headers["access-control-allow-headers"]), /Content-Type/);
  });

  test("lets a listed site log in and sets a cross-site cookie", async () => {
    const res = await cross.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: SITE, host: "api.atomc.test" },
      payload: { email: EMAIL, password: PASSWORD },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["access-control-allow-origin"], SITE);
    const setCookie = String(res.headers["set-cookie"]);
    assert.match(setCookie, /SameSite=None/);
    assert.match(setCookie, /Secure/);
  });

  test("still blocks writes from sites that are not listed", async () => {
    const res = await cross.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: "https://evil.test", host: "api.atomc.test" },
      payload: { email: EMAIL, password: PASSWORD },
    });
    assert.equal(res.statusCode, 403);
    assert.equal(res.headers["access-control-allow-origin"], undefined);
  });

  test("lets the listed site show uploaded images", async () => {
    const res = await cross.inject({ method: "GET", url: "/api/health", headers: { origin: SITE } });
    assert.equal(res.headers["cross-origin-resource-policy"], "cross-origin");
  });

  test("keeps images same-origin when no site is listed", async () => {
    const res = await app.inject({ method: "GET", url: "/api/health" });
    assert.equal(res.headers["cross-origin-resource-policy"], "same-origin");
  });

  test("refuses SameSite=None without secure cookies", async () => {
    await assert.rejects(
      buildApp({ db: openDb(":memory:"), uploadsDir, cookieSameSite: "none", secureCookies: false }),
      /COOKIE_SAMESITE=none/,
    );
  });
});
