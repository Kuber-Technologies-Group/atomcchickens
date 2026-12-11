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
  /**
   * Sites allowed to call the API from the browser with the login cookie (CORS), comma-separated
   * exact origins: CORS_ORIGINS=https://atomcchickens.co.zw,https://www.atomcchickens.co.zw
   * Empty: only the API's own domain (the site is served through a proxy on the same domain).
   */
  corsOrigins: parseOrigins(env.CORS_ORIGINS),
  /**
   * SameSite for the login cookie. "strict" works when the site and API share a registrable domain
   * (atomcchickens.co.zw and api.atomcchickens.co.zw). Use "none" only when they are on unrelated
   * domains; it requires Secure cookies (HTTPS).
   */
  cookieSameSite: parseSameSite(env.COOKIE_SAMESITE),
};

export type SameSite = "strict" | "lax" | "none";

export function parseSameSite(value: string | undefined): SameSite {
  const v = (value ?? "strict").trim().toLowerCase();
  if (v === "strict" || v === "lax" || v === "none") return v;
  throw new Error(`COOKIE_SAMESITE must be strict, lax or none (got "${value}").`);
}

/** Normalises "https://Example.com/, http://localhost:8080" to ["https://example.com", "http://localhost:8080"]. */
export function parseOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      try {
        const u = new URL(s);
        if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error();
        return u.origin;
      } catch {
        throw new Error(`CORS_ORIGINS has an invalid origin: "${s}". Use e.g. https://atomcchickens.co.zw`);
      }
    });
}
