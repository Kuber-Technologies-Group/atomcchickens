import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/use-toast";
import GalleryGrid from "@/components/gallery/GalleryGrid";
import GalleryLightbox from "@/components/gallery/GalleryLightbox";
import GalleryCategoryFilter from "@/components/gallery/GalleryCategoryFilter";
import GalleryUploadPanel from "@/components/gallery/GalleryUploadPanel";
import GalleryEditDialog from "@/components/gallery/GalleryEditDialog";
import { useGallery, useGalleryAdmin } from "@/hooks/useGallery";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { GALLERY_CATEGORIES, type GalleryCategory, type GalleryPhoto } from "@/types/gallery";

const isCategory = (v: string | null): v is GalleryCategory => !!v && (GALLERY_CATEGORIES as readonly string[]).includes(v);

const Gallery = () => {
  const [params, setParams] = useSearchParams();
  const activeCategory: GalleryCategory = isCategory(params.get("cat")) ? (params.get("cat") as GalleryCategory) : "All";
  const photoId = params.get("photo");

  const { photos, total, counts, isLoading, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useGallery(activeCategory);
  const { isAdmin } = useAuth();
  const { move, remove, refresh } = useGalleryAdmin();
  const { toast } = useToast();

  const [editing, setEditing] = useState<GalleryPhoto | null>(null);
  const [deleting, setDeleting] = useState<GalleryPhoto | null>(null);
  const [linkedPhoto, setLinkedPhoto] = useState<GalleryPhoto | null>(null);

  // The lightbox photo lives in the URL (?photo=id) so it can be shared.
  const lightboxPhoto = photoId ? photos.find(p => p.id === photoId) ?? linkedPhoto : null;

  useEffect(() => {
    if (!photoId || photos.some(p => p.id === photoId) || linkedPhoto?.id === photoId) return;
    let cancelled = false;
    api<{ photo: GalleryPhoto }>(`/api/gallery/${photoId}`)
      .then(({ photo }) => { if (!cancelled) setLinkedPhoto(photo); })
      .catch(() => { if (!cancelled) toast({ title: "That photo is no longer available", variant: "destructive" }); });
    return () => { cancelled = true; };
  }, [photoId, photos, linkedPhoto, toast]);

  const updateParams = useCallback((changes: Record<string, string | null>, replace = false) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      Object.entries(changes).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)));
      return next;
    }, { replace });
  }, [setParams]);

  const openPhoto = (p: GalleryPhoto) => updateParams({ photo: p.id });
  const navigatePhoto = useCallback((p: GalleryPhoto) => updateParams({ photo: p.id }, true), [updateParams]);
  const closePhoto = useCallback(() => updateParams({ photo: null }, true), [updateParams]);
  const setCategory = (c: GalleryCategory) => updateParams({ cat: c === "All" ? null : c, photo: null });

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Infinite scroll.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(entries => { if (entries[0].isIntersecting) loadMore(); }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      if (photoId === deleting.id) closePhoto();
      toast({ title: "Photo deleted" });
    } catch (error) {
      toast({ title: "Couldn't delete", description: (error as Error).message, variant: "destructive" });
    } finally {
      setDeleting(null);
    }
  };

  const allCount = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="min-h-screen bg-white">
      <SEO
        url="/gallery"
        title="Photo Gallery"
        description="Browse our gallery of award-winning exotic chicken breeds, farm life, ZITF champion birds, and chicks at Atomc Chickens, Bulawayo Zimbabwe."
        image={lightboxPhoto?.urls.large}
      />
      <Navigation />

      {/* Hero */}
      <div className="relative pt-32 bg-cream overflow-hidden">
        <div
          className="absolute inset-0 opacity-15 bg-cover bg-center"
          style={{ backgroundImage: "url('https://cdn.pixabay.com/photo/2016/11/29/05/25/chicken-1867521_1280.jpg')" }}
        />
        <div className="absolute inset-0 opacity-30"
          style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.4'/%3E%3C/svg%3E\")" }}
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
          <p className="font-playfair text-sm font-semibold text-warmBrown tracking-widest uppercase mb-3">Our Farm in Pictures</p>
          <h1 className="font-playfair text-5xl md:text-6xl font-bold text-charcoal mb-4 leading-tight">Photo Gallery</h1>
          <p className="text-lg text-charcoal/70 max-w-xl mx-auto font-inter">
            Champion birds, farm life, and the beauty of exotic poultry — straight from our farm in Bulawayo.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2 text-sm text-charcoal/50 font-inter">
            <span>{allCount} photos</span>
            <span>·</span>
            <span>{Object.keys(counts).length} categories</span>
          </div>
        </div>
      </div>

      {/* Filter + upload bar */}
      <div className="sticky top-16 z-30 bg-white/90 backdrop-blur-md border-b border-charcoal/8 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col sm:flex-row items-center gap-4 justify-between">
            <GalleryCategoryFilter active={activeCategory} onChange={setCategory} counts={counts} />
            {isAdmin && <GalleryUploadPanel onUploaded={refresh} />}
          </div>
          {isAdmin && activeCategory !== "All" && (
            <p className="mt-2 text-center text-xs text-charcoal/50 font-inter">Switch to "All" to reorder photos.</p>
          )}
        </div>
      </div>

      {/* Main grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {isError ? (
          <p className="py-24 text-center text-charcoal/70">Couldn't load the gallery right now. Please try again shortly.</p>
        ) : (
          <GalleryGrid
            photos={photos}
            loading={isLoading}
            onPhotoClick={openPhoto}
            admin={isAdmin ? {
              onEdit: setEditing,
              onDelete: setDeleting,
              onMove: (p, direction) => move.mutate({ id: p.id, direction }),
              canReorder: activeCategory === "All",
            } : undefined}
          />
        )}

        <div ref={sentinel} />
        {hasNextPage && (
          <div className="mt-10 flex justify-center">
            <Button variant="outline" onClick={loadMore} disabled={isFetchingNextPage}>
              {isFetchingNextPage ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Loading…</> : "Load more photos"}
            </Button>
          </div>
        )}
      </div>

      {lightboxPhoto && (
        <GalleryLightbox
          photo={lightboxPhoto}
          photos={photos.some(p => p.id === lightboxPhoto.id) ? photos : [lightboxPhoto]}
          total={total}
          onClose={closePhoto}
          onNavigate={navigatePhoto}
          onNearEnd={loadMore}
        />
      )}

      <GalleryEditDialog photo={editing} onClose={() => setEditing(null)} />

      <AlertDialog open={!!deleting} onOpenChange={open => { if (!open) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this photo?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.title ? `"${deleting.title}"` : "This photo"} and its image files will be permanently deleted. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Footer />
    </div>
  );
};

export default Gallery;
