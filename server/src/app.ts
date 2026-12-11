import Fastify, { type FastifyError } from "fastify";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { ZodError } from "zod";
import { getAdminForToken, SESSION_COOKIE } from "./auth.ts";
import type { SameSite } from "./config.ts";
import type { DB } from "./db.ts";
import { authRoutes } from "./routes/auth.ts";
import { blogRoutes } from "./routes/blog.ts";
import { galleryRoutes } from "./routes/gallery.ts";
import { uploadRoutes } from "./routes/uploads.ts";

export interface AppOptions {
  db: DB;
  uploadsDir: string;
  staticDir?: string | null;
  trustProxy?: boolean;
  secureCookies?: boolean;
  maxUploadBytes?: number;
  /** Exact origins (scheme://host[:port]) allowed to call the API cross-origin with credentials. */
  corsOrigins?: string[];
  cookieSameSite?: SameSite;
  logger?: boolean;
}

export interface RouteContext {
  db: DB;
  uploadsDir: string;
  secureCookies: boolean;
  cookieSameSite: SameSite;
}

const safeHost = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
};

export async function buildApp(opts: AppOptions) {
  const corsOrigins = new Set(opts.corsOrigins ?? []);
  const cookieSameSite = opts.cookieSameSite ?? "strict";
  if (cookieSameSite === "none" && !opts.secureCookies) {
    throw new Error("COOKIE_SAMESITE=none needs secure cookies (HTTPS): browsers drop SameSite=None cookies without Secure.");
  }

  const app = Fastify({
    logger: opts.logger ?? false,
    trustProxy: opts.trustProxy ?? false,
    bodyLimit: 1024 * 1024,
  });

  // CSP is off for now: index.html loads Google Analytics and Lovable inline scripts.
  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    // When the site lives on another domain it must be able to show /uploads images.
    crossOriginResourcePolicy: { policy: corsOrigins.size ? "cross-origin" : "same-origin" },
  });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  await app.register(multipart, {
    limits: { fileSize: opts.maxUploadBytes ?? 15 * 1024 * 1024, files: 1, fields: 10 },
  });

  // CORS for the site's own domains (CORS_ORIGINS), with the login cookie. Other origins get no
  // CORS headers, so browsers keep them from reading responses.
  app.addHook("onRequest", async (request, reply) => {
    const origin = request.headers.origin;
    if (!origin || !corsOrigins.has(origin)) return;
    reply.header("Access-Control-Allow-Origin", origin);
    reply.header("Access-Control-Allow-Credentials", "true");
    reply.header("Vary", "Origin");
    if (request.method === "OPTIONS" && request.headers["access-control-request-method"]) {
      reply.header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE");
      reply.header("Access-Control-Allow-Headers", "Content-Type");
      reply.header("Access-Control-Max-Age", "600");
      return reply.code(204).send();
    }
  });

  // Resolve the admin (if any) once per request.
  app.decorateRequest("admin", null);
  app.addHook("onRequest", async (request) => {
    request.admin = getAdminForToken(opts.db, request.cookies[SESSION_COOKIE]);
  });

  // Defence in depth against CSRF (on top of SameSite cookies):
  // writes must come from the API's own origin or one listed in CORS_ORIGINS.
  app.addHook("onRequest", async (request, reply) => {
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
    const origin = request.headers.origin;
    if (!origin || corsOrigins.has(origin)) return;
    // request.host honours X-Forwarded-Host when trustProxy is on (reverse proxies that rewrite Host).
    if (safeHost(origin) !== request.host) {
      return reply.code(403).send({ error: "Cross-site request blocked." });
    }
  });

  app.setErrorHandler((err: FastifyError, request, reply) => {
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return reply.code(400).send({
        error: first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid input.",
      });
    }
    if (err.code === "FST_REQ_FILE_TOO_LARGE") {
      return reply.code(413).send({ error: "That image is too large." });
    }
    const status = err.statusCode ?? 500;
    if (status >= 500) request.log.error(err);
    return reply.code(status).send({ error: status >= 500 ? "Something went wrong on the server." : err.message });
  });

  const ctx: RouteContext = {
    db: opts.db,
    uploadsDir: opts.uploadsDir,
    secureCookies: opts.secureCookies ?? false,
    cookieSameSite,
  };

  app.get("/api/health", async () => {
    opts.db.prepare("SELECT 1").get();
    return { ok: true };
  });
  await app.register(authRoutes(ctx), { prefix: "/api/auth" });
  await app.register(blogRoutes(ctx), { prefix: "/api/blog" });
  await app.register(galleryRoutes(ctx), { prefix: "/api/gallery" });
  await app.register(uploadRoutes(ctx), { prefix: "/api/uploads" });

  // Processed images: content-addressed by random key, so cache forever.
  mkdirSync(opts.uploadsDir, { recursive: true });
  await app.register(fastifyStatic, {
    root: opts.uploadsDir,
    prefix: "/uploads/",
    decorateReply: false,
    immutable: true,
    maxAge: "365d",
  });

  // Built SPA.
  const staticDir = opts.staticDir && existsSync(path.join(opts.staticDir, "index.html")) ? opts.staticDir : null;
  if (staticDir) {
    await app.register(fastifyStatic, {
      root: staticDir,
      prefix: "/",
      wildcard: false,
      setHeaders(res, filePath) {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.header("Cache-Control", "public, max-age=31536000, immutable");
        } else {
          res.header("Cache-Control", "no-cache");
        }
      },
    });
  }

  app.setNotFoundHandler((request, reply) => {
    const isApi = request.url.startsWith("/api/") || request.url.startsWith("/uploads/");
    if (!isApi && staticDir && request.method === "GET") {
      // Client-side routes (/blog/..., /gallery, …) all serve index.html.
      return reply.header("Cache-Control", "no-cache").sendFile("index.html", staticDir);
    }
    return reply.code(404).send({ error: "Not found." });
  });

  return app;
}
