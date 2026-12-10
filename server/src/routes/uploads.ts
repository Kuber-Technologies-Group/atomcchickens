import type { FastifyPluginAsync } from "fastify";
import { requireAdmin } from "../auth.ts";
import type { RouteContext } from "../app.ts";
import { imageUrls, storeImage } from "../images.ts";
import { readSingleFile } from "./gallery.ts";

/** Standalone image upload, used for blog cover images. */
export const uploadRoutes =
  ({ uploadsDir }: RouteContext): FastifyPluginAsync =>
  async (app) => {
    app.post("/image", { preHandler: requireAdmin }, async (request, reply) => {
      const { file } = await readSingleFile(request);
      const stored = await storeImage(file, uploadsDir);
      return reply.code(201).send({ width: stored.width, height: stored.height, urls: imageUrls(stored.key) });
    });
  };
