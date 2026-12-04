import path from "node:path";

const env = process.env;

export const config = {
  port: Number(env.PORT ?? 3000),
  host: env.HOST ?? "0.0.0.0",
  /** Holds app.db and uploads/. Mount a volume here in production. */
  dataDir: path.resolve(env.DATA_DIR ?? "./data"),
  /** Built SPA (vite `dist/`). When unset the server only serves the API. */
  staticDir: env.STATIC_DIR ? path.resolve(env.STATIC_DIR) : null,
  /** Set when running behind a reverse proxy (Caddy, Fly, Render…) so client IPs and HTTPS are detected. */
  trustProxy: env.TRUST_PROXY === "true",
  isProduction: env.NODE_ENV === "production",
  /** Secure-only cookies. On by default in production; COOKIE_SECURE=false only for plain-HTTP testing. */
  secureCookies: env.COOKIE_SECURE ? env.COOKIE_SECURE === "true" : env.NODE_ENV === "production",
  maxUploadBytes: Number(env.MAX_UPLOAD_MB ?? 15) * 1024 * 1024,
};
