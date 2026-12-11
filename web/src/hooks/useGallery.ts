import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { GalleryCategory, GalleryPhoto, PhotoCategory } from "@/types/gallery";

const PAGE_SIZE = 24;

interface GalleryPage {
  photos: GalleryPhoto[];
  total: number;
  counts: Record<string, number>;
}

export const galleryKey = ["gallery"] as const;

export const useGallery = (category: GalleryCategory) => {
  const query = useInfiniteQuery({
    queryKey: [...galleryKey, category],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(pageParam) });
      if (category !== "All") params.set("category", category);
      return api<GalleryPage>(`/api/gallery?${params}`);
    },
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.photos.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
  });

  const pages = query.data?.pages ?? [];
  return {
    ...query,
    photos: pages.flatMap((p) => p.photos),
    total: pages[0]?.total ?? 0,
    counts: pages[0]?.counts ?? {},
  };
};

export interface PhotoEdit {
  title: string | null;
  caption: string | null;
  alt_text: string | null;
  category: PhotoCategory;
  is_featured: boolean;
}

export const useGalleryAdmin = () => {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: galleryKey });

  const update = useMutation({
    mutationFn: ({ id, edit }: { id: string; edit: Partial<PhotoEdit> }) =>
      api<{ photo: GalleryPhoto }>(`/api/gallery/${id}`, { method: "PATCH", json: edit }),
    onSuccess: refresh,
  });

  const move = useMutation({
    mutationFn: ({ id, direction }: { id: string; direction: "earlier" | "later" | "first" }) =>
      api(`/api/gallery/${id}/move`, { method: "POST", json: { direction } }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api<void>(`/api/gallery/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });

  return { update, move, remove, refresh };
};
