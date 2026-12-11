import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import {
  createSession,
  deleteSession,
  getDummyHash,
  requireAdmin,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  verifyPassword,
} from "../auth.ts";
import type { RouteContext } from "../app.ts";

const LoginBody = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(200),
});

export const authRoutes =
  ({ db, secureCookies, cookieSameSite }: RouteContext): FastifyPluginAsync =>
  async (app) => {
    app.post(
      "/login",
      { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
      async (request, reply) => {
        const { email, password } = LoginBody.parse(request.body);
        const row = db
          .prepare("SELECT id, email, name, password_hash FROM admins WHERE email = ?")
          .get(email) as { id: string; email: string; name: string; password_hash: string } | undefined;

        const ok = await verifyPassword(password, row?.password_hash ?? (await getDummyHash()));
        if (!row || !ok) {
          return reply.code(401).send({ error: "Incorrect email or password." });
        }

        const { token } = createSession(db, row.id);
        reply.setCookie(SESSION_COOKIE, token, {
          path: "/",
          httpOnly: true,
          sameSite: cookieSameSite,
          secure: secureCookies,
          maxAge: Math.floor(SESSION_TTL_MS / 1000),
        });
        return { admin: { id: row.id, email: row.email, name: row.name } };
      },
    );

    app.post("/logout", { preHandler: requireAdmin }, async (request, reply) => {
      const token = request.cookies[SESSION_COOKIE];
      if (token) deleteSession(db, token);
      reply.clearCookie(SESSION_COOKIE, { path: "/", sameSite: cookieSameSite, secure: secureCookies });
      return reply.code(204).send();
    });

    app.get("/me", async (request) => ({ admin: request.admin }));
  };
