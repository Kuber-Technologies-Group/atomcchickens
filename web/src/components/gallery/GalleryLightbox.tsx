import { useCallback, useEffect, useRef } from "react";
import { X, ChevronLeft, ChevronRight, Download, Share2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import type { GalleryPhoto } from "@/types/gallery";
import { assetUrl } from "@/lib/api";

interface GalleryLightboxProps {
  photo: GalleryPhoto;
  photos: GalleryPhoto[];
  /** Total photos in the current filter (may be more than are loaded). */
  total: number;
  onClose: () => void;
  onNavigate: (photo: GalleryPhoto) => void;
  /** Called when the user reaches the last loaded photo, so more can be fetched. */
  onNearEnd?: () => void;
}

const GalleryLightbox = ({ photo, photos, total, onClose, onNavigate, onNearEnd }: GalleryLightboxProps) => {
  const { toast } = useToast();
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const currentIndex = Math.max(0, photos.findIndex(p => p.id === photo.id));
  const hasMany = photos.length > 1;

  const goPrev = useCallback(() => {
    if (hasMany) onNavigate(photos[(currentIndex - 1 + photos.length) % photos.length]);
  }, [currentIndex, photos, onNavigate, hasMany]);

  const goNext = useCallback(() => {
    if (hasMany) onNavigate(photos[(currentIndex + 1) % photos.length]);
  }, [currentIndex, photos, onNavigate, hasMany]);

  useEffect(() => {
    if (currentIndex >= photos.length - 2) onNearEnd?.();
  }, [currentIndex, photos.length, onNearEnd]);

  // Preload neighbours so arrows feel instant.
  useEffect(() => {
    if (!hasMany) return;
    [photos[(currentIndex + 1) % photos.length], photos[(currentIndex - 1 + photos.length) % photos.length]].forEach(p => {
      const img = new Image();
      img.src = assetUrl(p.urls.large);
    });
  }, [currentIndex, photos, hasMany]);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      previouslyFocused?.focus?.();
    };
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose, goPrev, goNext]);

  const handleShare = () => {
    const url = `${window.location.origin}/gallery?photo=${photo.id}`;
    const title = photo.title || "Atomc Chickens gallery";
    if (navigator.share) {
      navigator.share({ title, url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(url).then(() => toast({ title: "Link copied!" }));
    }
  };

  const label = photo.title || photo.caption || "Gallery photo";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{ background: "rgba(10,8,6,0.96)" }}
      onClick={onClose}
      onTouchStart={e => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) (dx > 0 ? goPrev : goNext)();
      }}
    >
      <style>{`
        @keyframes lb-in { from{opacity:0;transform:scale(0.94)} to{opacity:1;transform:scale(1)} }
        @keyframes img-fade { from{opacity:0} to{opacity:1} }
        .lb-image { animation: lb-in 0.22s cubic-bezier(.34,1.56,.64,1) forwards; }
        .lb-img-inner { animation: img-fade 0.2s ease forwards; }
      `}</style>

      {/* Top bar */}
      <div
        className="absolute top-0 left-0 right-0 flex items-start justify-between gap-4 px-6 py-4 z-10"
        style={{ background: "linear-gradient(to bottom,rgba(0,0,0,0.65),transparent)" }}
        onClick={e => e.stopPropagation()}
      >
        <div className="min-w-0">
          {photo.title && <p className="text-white font-playfair text-lg font-semibold">{photo.title}</p>}
          {photo.caption && <p className="text-white/60 text-sm font-inter mt-0.5">{photo.caption}</p>}
          <p className="text-white/40 text-xs mt-1 font-inter">{photo.category}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={handleShare} aria-label="Share photo" title="Share"
            className="p-2 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors">
            <Share2 className="w-5 h-5" />
          </button>
          <a href={assetUrl(photo.urls.full)} download aria-label="Download full-size photo" title="Download"
            className="p-2 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors">
            <Download className="w-5 h-5" />
          </a>
          <button ref={closeRef} onClick={onClose} aria-label="Close"
            className="p-2 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>
      </div>

      {hasMany && (
        <button onClick={e => { e.stopPropagation(); goPrev(); }} aria-label="Previous photo"
          className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 p-3 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-all z-10">
          <ChevronLeft className="w-8 h-8" />
        </button>
      )}

      <div className="lb-image relative max-w-[90vw] max-h-[85vh] flex items-center justify-center" onClick={e => e.stopPropagation()}>
        <img
          key={photo.id}
          src={assetUrl(photo.urls.large)}
          alt={photo.alt_text || label}
          className="lb-img-inner max-w-[90vw] max-h-[85vh] object-contain rounded-lg shadow-2xl"
        />
      </div>

      {hasMany && (
        <button onClick={e => { e.stopPropagation(); goNext(); }} aria-label="Next photo"
          className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-3 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-all z-10">
          <ChevronRight className="w-8 h-8" />
        </button>
      )}

      {hasMany && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-3 py-1 text-sm font-inter text-white/80" aria-live="polite">
          {currentIndex + 1} / {Math.max(total, photos.length)}
        </div>
      )}
    </div>
  );
};

export default GalleryLightbox;
