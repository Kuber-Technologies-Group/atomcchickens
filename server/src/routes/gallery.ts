import { randomUUID } from "node:crypto";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { z } from "zod";
import { requireAdmin } from "../auth.ts";
import type { RouteContext } from "../app.ts";
import { transaction } from "../db.ts";
import { deleteImage, ImageError, imageUrls, storeImage } from "../images.ts";

export const GALLERY_CATEGORIES = ["Birds", "Awards", "Farm", "Chicks", "Eggs", "Events"] as const;

interface PhotoRow {
  id: string;
  title: string | null;
  caption: string | null;
  alt_text: string | null;
  category: string;
  file_key: string;
  width: number;
  height: number;
  sort_order: number;
  is_featured: number;
  created_at: string;
}

const toPhoto = ({ file_key, is_featured, ...rest }: PhotoRow) => ({
  ...rest,
  is_featured: is_featured === 1,
  urls: imageUrls(file_key),
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null)
    .nullable()
    .optional();

const PhotoFields = z.object({
  title: optionalText(150),
  caption: optionalText(500),
  alt_text: optionalText(300),
  category: z.enum(GALLERY_CATEGORIES),
  is_featured: z.boolean().optional(),
});

const ListQuery = z.object({
  category: z.enum(GALLERY_CATEGORIES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  offset: z.coerce.number().int().min(0).default(0),
});

const MoveBody = z.object({ direction: z.enum(["earlier", "later", "first"]) });

/** Reads a multipart request with exactly one file plus text fields. */
export async function readSingleFile(request: FastifyRequest) {
  const fields: Record<string, string> = {};
  let file: Buffer | null = null;
  for await (const part of request.parts()) {
    if (part.type === "file") {
      file = await part.toBuffer();
    } else if (typeof part.value === "string") {
      fields[part.fieldname] = part.value;
    }
  }
  if (!file || file.length === 0) throw new ImageError("No image was attached.");
  return { file, fields };
}

const ORDER = "ORDER BY sort_order ASC, created_at DESC";

export const galleryRoutes =
  ({ db, uploadsDir }: RouteContext): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async (request) => {
      const { category, limit, offset } = ListQuery.parse(request.query);
      const where = category ? "WHERE category = ?" : "";
      const params = category ? [category] : [];

      const photos = db
        .prepare(`SELECT * FROM gallery_photos ${where} ${ORDER} LIMIT ? OFFSET ?`)
        .all(...params, limit, offset) as unknown as PhotoRow[];
      const { total } = db.prepare(`SELECT COUNT(*) AS total FROM gallery_photos ${where}`).get(...params) as {
        total: number;
      };
      const counts = Object.fromEntries(
        (
          db.prepare("SELECT category, COUNT(*) AS n FROM gallery_photos GROUP BY category").all() as {
            category: string;
            n: number;
          }[]
        ).map((r) => [r.category, r.n]),
      );
      return { photos: photos.map(toPhoto), total, counts };
    });

    app.get<{ Params: { id: string } }>("/:id", async (request, reply) => {
      const row = db.prepare("SELECT * FROM gallery_photos WHERE id = ?").get(request.params.id) as PhotoRow | undefined;
      if (!row) return reply.code(404).send({ error: "Photo not found." });
      return { photo: toPhoto(row) };
    });

    app.post("/", { preHandler: requireAdmin }, async (request, reply) => {
      const { file, fields } = await readSingleFile(request);
      const meta = PhotoFields.parse({ ...fields, is_featured: fields.is_featured === "true" });
      const stored = await storeImage(file, uploadsDir);

      const id = randomUUID();
      try {
        // New photos go to the front of the gallery.
        const { minOrder } = db.prepare("SELECT COALESCE(MIN(sort_order), 0) AS minOrder FROM gallery_photos").get() as {
          minOrder: number;
        };
        db.prepare(
          `INSERT INTO gallery_photos (id, title, caption, alt_text, category, file_key, width, height, sort_order, is_featured)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          id,
          meta.title ?? null,
          meta.caption ?? null,
          meta.alt_text ?? null,
          meta.category,
          stored.key,
          stored.width,
          stored.height,
          minOrder - 1,
          meta.is_featured ? 1 : 0,
        );
      } catch (err) {
        await deleteImage(stored.key, uploadsDir);
        throw err;
      }
      const row = db.prepare("SELECT * FROM gallery_photos WHERE id = ?").get(id) as unknown as PhotoRow;
      return reply.code(201).send({ photo: toPhoto(row) });
    });

    app.patch<{ Params: { id: string } }>("/:id", { preHandler: requireAdmin }, async (request, reply) => {
      const body = PhotoFields.partial().parse(request.body);
      const existing = db.prepare("SELECT * FROM gallery_photos WHERE id = ?").get(request.params.id) as
        | PhotoRow
        | undefined;
      if (!existing) return reply.code(404).send({ error: "Photo not found." });

      const pick = <T>(value: T | undefined, fallback: T) => (value !== undefined ? value : fallback);
      db.prepare(
        `UPDATE gallery_photos SET title = ?, caption = ?, alt_text = ?, category = ?, is_featured = ? WHERE id = ?`,
      ).run(
        pick(body.title, existing.title),
        pick(body.caption, existing.caption),
        pick(body.alt_text, existing.alt_text),
        pick(body.category, existing.category),
        body.is_featured !== undefined ? (body.is_featured ? 1 : 0) : existing.is_featured,
        existing.id,
      );
      const row = db.prepare("SELECT * FROM gallery_photos WHERE id = ?").get(existing.id) as unknown as PhotoRow;
      return { photo: toPhoto(row) };
    });

    /** Moves a photo one place earlier/later in the overall order, or to the front. */
    app.post<{ Params: { id: string } }>("/:id/move", { preHandler: requireAdmin }, async (request, reply) => {
      const { direction } = MoveBody.parse(request.body);
      const ids = (db.prepare(`SELECT id FROM gallery_photos ${ORDER}`).all() as { id: string }[]).map((r) => r.id);
      const index = ids.indexOf(request.params.id);
      if (index === -1) return reply.code(404).send({ error: "Photo not found." });

      const [moved] = ids.splice(index, 1);
      const target =
        direction === "first" ? 0 : direction === "earlier" ? Math.max(0, index - 1) : Math.min(ids.length, index + 1);
      ids.splice(target, 0, moved);

      transaction(db, () => {
        const update = db.prepare("UPDATE gallery_photos SET sort_order = ? WHERE id = ?");
        ids.forEach((id, i) => update.run(i, id));
      });
      return { position: target };
    });

    app.delete<{ Params: { id: string } }>("/:id", { preHandler: requireAdmin }, async (request, reply) => {
      const row = db.prepare("SELECT file_key FROM gallery_photos WHERE id = ?").get(request.params.id) as
        | { file_key: string }
        | undefined;
      if (!row) return reply.code(404).send({ error: "Photo not found." });
      db.prepare("DELETE FROM gallery_photos WHERE id = ?").run(request.params.id);
      await deleteImage(row.file_key, uploadsDir);
      return reply.code(204).send();
    });
  };
