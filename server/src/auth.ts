import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { DB } from "./db.ts";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LEN = 64;

export const SESSION_COOKIE = "atomc_session";
export const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export interface Admin {
  id: string;
  email: string;
  name: string;
}

declare module "fastify" {
  interface FastifyRequest {
    admin: Admin | null;
  }
}

// ── Passwords ────────────────────────────────────────────────────────────────

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEY_LEN, SCRYPT);
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), hash.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, saltB64, hashB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: SCRYPT.maxmem,
  });
  return timingSafeEqual(actual, expected);
}

/** Used when the email doesn't exist so failed logins take the same time either way. */
let dummyHash: Promise<string> | null = null;
export const getDummyHash = () => (dummyHash ??= hashPassword(randomUUID()));

// ── Admins ───────────────────────────────────────────────────────────────────

export async function upsertAdmin(db: DB, email: string, name: string, password: string): Promise<"created" | "updated"> {
  const passwordHash = await hashPassword(password);
  const existing = db.prepare("SELECT id FROM admins WHERE email = ?").get(email) as { id: string } | undefined;
  if (existing) {
    db.prepare("UPDATE admins SET name = ?, password_hash = ? WHERE id = ?").run(name, passwordHash, existing.id);
    // A password reset signs the admin out everywhere.
    db.prepare("DELETE FROM sessions WHERE admin_id = ?").run(existing.id);
    return "updated";
  }
  db.prepare("INSERT INTO admins (id, email, name, password_hash) VALUES (?, ?, ?, ?)").run(
    randomUUID(),
    email,
    name,
    passwordHash,
  );
  return "created";
}

// ── Sessions ─────────────────────────────────────────────────────────────────

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function createSession(db: DB, adminId: string): { token: string; expires: Date } {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_TTL_MS);
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(new Date().toISOString());
  db.prepare("INSERT INTO sessions (id_hash, admin_id, expires_at) VALUES (?, ?, ?)").run(
    hashToken(token),
    adminId,
    expires.toISOString(),
  );
  return { token, expires };
}

export function deleteSession(db: DB, token: string) {
  db.prepare("DELETE FROM sessions WHERE id_hash = ?").run(hashToken(token));
}

export function getAdminForToken(db: DB, token: string | undefined): Admin | null {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT a.id, a.email, a.name FROM sessions s
       JOIN admins a ON a.id = s.admin_id
       WHERE s.id_hash = ? AND s.expires_at > ?`,
    )
    .get(hashToken(token), new Date().toISOString()) as Admin | undefined;
  return row ? { id: row.id, email: row.email, name: row.name } : null;
}

// ── Route guard ──────────────────────────────────────────────────────────────

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
  if (!request.admin) {
    return reply.code(401).send({ error: "Please log in as an admin." });
  }
}
