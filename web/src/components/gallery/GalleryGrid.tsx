import { type ReactNode, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Pencil, Star, Trash2 } from "lucide-react";
import { type GalleryPhoto, photoSrcSet } from "@/types/gallery";
import { assetUrl } from "@/lib/api";

interface GalleryGridProps {
  photos: GalleryPhoto[];
  loading: boolean;
  onPhotoClick: (photo: GalleryPhoto) => void;
  /** Admin controls; omitted for visitors. */
  admin?: {
    onEdit: (photo: GalleryPhoto) => void;
    onDelete: (photo: GalleryPhoto) => void;
    onMove: (photo: GalleryPhoto, direction: "earlier" | "later") => void;
    canReorder: boolean;
  };
}

/** 1 / 2 / 3 columns, matching Tailwind's sm and lg breakpoints. */
const useColumnCount = () => {
  const get = () => (window.matchMedia("(min-width: 1024px)").matches ? 3 : window.matchMedia("(min-width: 640px)").matches ? 2 : 1);
  const [count, setCount] = useState(get);
  useEffect(() => {
    const onResize = () => setCount(get());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return count;
};

const AdminButton = ({ label, onClick, children, danger }: {
  label: string; onClick: () => void; children: ReactNode; danger?: boolean;
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={e => { e.stopPropagation(); onClick(); }}
    className={`rounded-full bg-black/60 p-1.5 text-white backdrop-blur transition-colors ${danger ? "hover:bg-red-600" : "hover:bg-warmBrown"}`}
  >
    {children}
  </button>
);

const GalleryGrid = ({ photos, loading, onPhotoClick, admin }: GalleryGridProps) => {
  const [loadedIds, setLoadedIds] = useState<Set<string>>(new Set());
  const columnCount = useColumnCount();

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true" aria-label="Loading gallery">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-xl bg-cream animate-pulse" style={{ aspectRatio: i % 2 ? "4 / 5" : "4 / 3" }} />
        ))}
      </div>
    );
  }

  if (photos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-center">
        <div className="text-6xl mb-4">🐓</div>
        <h3 className="font-playfair text-2xl text-charcoal mb-2">No photos yet</h3>
        <p className="text-charcoal/60 font-inter">Photos will appear here once uploaded.</p>
      </div>
    );
  }

  // Masonry: deal photos into columns left-to-right so the order reads across rows.
  const columns: { photo: GalleryPhoto; index: number }[][] = Array.from({ length: columnCount }, () => []);
  photos.forEach((photo, index) => columns[index % columnCount].push({ photo, index }));

  return (
    <div className="flex gap-4 items-start">
      {columns.map((col, c) => (
        <div key={c} className="flex-1 min-w-0 space-y-4">
          {col.map(({ photo, index }) => (
            <div
              key={photo.id}
              role="button"
              tabIndex={0}
              aria-label={`Open photo: ${photo.title || photo.caption || photo.category}`}
              className="group relative cursor-pointer overflow-hidden rounded-xl bg-cream focus:outline-none focus-visible:ring-2 focus-visible:ring-warmBrown"
              style={{
                aspectRatio: `${photo.width} / ${photo.height}`,
                animation: "gallery-item-in 0.45s ease forwards",
                animationDelay: `${Math.min((index % 24) * 40, 400)}ms`,
                opacity: 0,
              }}
              onClick={() => onPhotoClick(photo)}
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPhotoClick(photo); } }}
            >
              {!loadedIds.has(photo.id) && <div className="absolute inset-0 bg-cream animate-pulse" />}

              <img
                src={assetUrl(photo.urls.small)}
                srcSet={photoSrcSet(photo)}
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                width={photo.width}
                height={photo.height}
                alt={photo.alt_text || photo.title || photo.caption || `Gallery photo ${index + 1}`}
                className={`h-full w-full object-cover transition-all duration-500 group-hover:scale-105 ${loadedIds.has(photo.id) ? "opacity-100" : "opacity-0"}`}
                onLoad={() => setLoadedIds(prev => new Set(prev).add(photo.id))}
                loading="lazy"
                decoding="async"
              />

              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-4">
                {photo.title && <p className="text-white font-playfair font-semibold text-base leading-tight">{photo.title}</p>}
                {photo.caption && <p className="text-white/75 font-inter text-sm mt-1 line-clamp-2">{photo.caption}</p>}
                <span className="mt-2 inline-block text-xs font-inter font-medium text-mutedGold bg-black/30 px-2 py-0.5 rounded-full w-fit">
                  {photo.category}
                </span>
              </div>

              {photo.is_featured && (
                <span className="absolute top-2 left-2 rounded-full bg-black/60 p-1.5 text-mutedGold" title="Featured">
                  <Star className="h-3.5 w-3.5 fill-current" />
                </span>
              )}

              {admin && (
                <div className="absolute top-2 right-2 flex gap-1">
                  {admin.canReorder && (
                    <>
                      <AdminButton label="Move earlier" onClick={() => admin.onMove(photo, "earlier")}>
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </AdminButton>
                      <AdminButton label="Move later" onClick={() => admin.onMove(photo, "later")}>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </AdminButton>
                    </>
                  )}
                  <AdminButton label="Edit photo" onClick={() => admin.onEdit(photo)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </AdminButton>
                  <AdminButton label="Delete photo" danger onClick={() => admin.onDelete(photo)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </AdminButton>
                </div>
              )}
            </div>
          ))}
        </div>
      ))}

      <style>{`
        @keyframes gallery-item-in {
          from { opacity:0; transform: translateY(16px); }
          to   { opacity:1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default GalleryGrid;
