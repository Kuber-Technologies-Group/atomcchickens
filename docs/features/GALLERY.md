# Gallery — current state

**Status:** Working, served by the Node API (`api.atomcchickens/src/routes/gallery.ts`). Images are stored in the container's `/data/uploads` volume.

## Visitor features
- Masonry grid, filled left to right so the admin's ordering reads naturally. 1/2/3 columns depending on screen width.
- Responsive thumbnails (`srcset` 400/800/1600 px WebP). Width and height are known up front, so tiles don't jump while loading.
- Category filter with counts, stored in the URL (`?cat=Awards`).
- Infinite scroll in pages of 24, plus a "Load more" button.
- Lightbox:
  - keyboard (Esc, ←, →) and swipe on mobile;
  - "n / total" counter;
  - neighbouring photos are preloaded;
  - Share copies a `?photo=<id>` link that opens straight to that photo;
  - Download gives the full-size JPEG;
  - accessible: dialog role, focus moves in and back out.

## Admin features
- **Upload:** many photos at once by drag and drop, each with its own title/caption/category, a progress bar and retry. JPEG/PNG/WEBP up to 15 MB each.
- On upload the server:
  - checks the file really is an image, by its bytes rather than its name;
  - auto-rotates it;
  - **removes EXIF metadata, including GPS location**;
  - writes the 4 sizes.
- **Edit:** title, caption, alt text, category, featured.
- **Reorder:** ← / → on each tile (in the "All" view), or "Move to front" in the edit dialog. New uploads go first.
- **Delete:** confirmation; removes the database row and all image files.

## Files
| Piece | File |
|---|---|
| API | `api.atomcchickens/src/routes/gallery.ts`, `api.atomcchickens/src/images.ts` |
| Hook | `src/hooks/useGallery.ts` (`useGallery`, `useGalleryAdmin`) |
| Page | `src/pages/Gallery.tsx` |
| Components | `src/components/gallery/*` (Grid, Lightbox, CategoryFilter, UploadPanel, EditDialog) |

## Not supported / next
- **iPhone HEIC** photos are rejected with instructions, because `sharp`'s prebuilt binaries can't decode HEIC. Set the camera to "Most Compatible", or export as JPEG.
- Drag-and-drop reordering and bulk actions.
- Linking photos to breeds (a "Photos of this breed" strip on breed pages).
- Featured photos on the homepage. The `is_featured` flag exists, but no strip shows them yet.
