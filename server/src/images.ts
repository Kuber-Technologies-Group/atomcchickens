import { randomUUID } from "node:crypto";
import { mkdir, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

sharp.cache(false); // keep memory flat in a small container

const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp", "avif", "gif", "tiff"]);
const WIDTHS = [400, 800, 1600] as const;
const FULL_MAX = 2560;

export interface StoredImage {
  key: string;
  width: number;
  height: number;
}

export interface ImageUrls {
  small: string;
  medium: string;
  large: string;
  full: string;
}

export class ImageError extends Error {
  statusCode = 400;
}

/**
 * Validates the bytes (not the file name) and writes:
 *   <key>-400.webp, <key>-800.webp, <key>-1600.webp, <key>-full.jpg
 * EXIF/GPS metadata is dropped: sharp strips metadata unless asked to keep it.
 */
export async function storeImage(input: Buffer, uploadsDir: string): Promise<StoredImage> {
  let format: string | undefined;
  try {
    format = (await sharp(input).metadata()).format;
  } catch {
    throw new ImageError("That file isn't a readable image.");
  }
  if (!format || !ACCEPTED_FORMATS.has(format)) {
    throw new ImageError(
      format === "heif"
        ? "HEIC photos aren't supported. On iPhone choose Settings → Camera → Formats → Most Compatible, or export as JPEG."
        : "Please upload a JPEG, PNG or WEBP image.",
    );
  }

  await mkdir(uploadsDir, { recursive: true });
  const key = randomUUID();
  // .rotate() applies the EXIF orientation before the metadata is discarded.
  const base = () => sharp(input, { failOn: "error" }).rotate();

  const full = await base()
    .resize({ width: FULL_MAX, height: FULL_MAX, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88, mozjpeg: true })
    .toFile(path.join(uploadsDir, `${key}-full.jpg`));

  await Promise.all(
    WIDTHS.map((w) =>
      base()
        .resize({ width: w, withoutEnlargement: true })
        .webp({ quality: w <= 400 ? 72 : 78 })
        .toFile(path.join(uploadsDir, `${key}-${w}.webp`)),
    ),
  );

  return { key, width: full.width, height: full.height };
}

export function imageUrls(key: string): ImageUrls {
  return {
    small: `/uploads/${key}-400.webp`,
    medium: `/uploads/${key}-800.webp`,
    large: `/uploads/${key}-1600.webp`,
    full: `/uploads/${key}-full.jpg`,
  };
}

export async function deleteImage(key: string, uploadsDir: string) {
  if (!/^[0-9a-f-]{36}$/.test(key)) return;
  const files = await readdir(uploadsDir).catch(() => [] as string[]);
  await Promise.all(
    files.filter((f) => f.startsWith(`${key}-`)).map((f) => unlink(path.join(uploadsDir, f)).catch(() => {})),
  );
}
