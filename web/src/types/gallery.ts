import { assetUrl } from "@/lib/api";

export interface ImageUrls {
  /** 400 px wide WebP */
  small: string;
  /** 800 px wide WebP */
  medium: string;
  /** 1600 px wide WebP */
  large: string;
  /** Full-size JPEG (max 2560 px), for download */
  full: string;
}

export interface GalleryPhoto {
  id: string;
  title: string | null;
  caption: string | null;
  alt_text: string | null;
  category: PhotoCategory;
  width: number;
  height: number;
  sort_order: number;
  is_featured: boolean;
  created_at: string;
  urls: ImageUrls;
}

export const GALLERY_CATEGORIES = [
  "All",
  "Birds",
  "Awards",
  "Farm",
  "Chicks",
  "Eggs",
  "Events",
] as const;

export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number];
export type PhotoCategory = Exclude<GalleryCategory, "All">;

export const PHOTO_CATEGORIES = GALLERY_CATEGORIES.filter((c): c is PhotoCategory => c !== "All");

/** `srcset` for responsive gallery images. */
export const photoSrcSet = (p: GalleryPhoto) =>
  `${assetUrl(p.urls.small)} 400w, ${assetUrl(p.urls.medium)} 800w, ${assetUrl(p.urls.large)} 1600w`;
