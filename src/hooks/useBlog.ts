import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import type { BlogPost, BlogPostInput } from "@/types/blog";

// Admin status is part of the key: admins also see drafts.
const keys = {
  all: ["blog"] as const,
  list: (isAdmin: boolean) => ["blog", "list", isAdmin] as const,
  post: (slug: string, isAdmin: boolean) => ["blog", "post", slug, isAdmin] as const,
};

export const useBlogPosts = () => {
  const { isAdmin, loading } = useAuth();
  return useQuery({
    queryKey: keys.list(isAdmin),
    queryFn: () => api<{ posts: BlogPost[]; total: number }>("/api/blog?limit=100"),
    select: (d) => d.posts,
    enabled: !loading,
  });
};

export const useBlogPost = (slug: string | undefined) => {
  const { isAdmin, loading } = useAuth();
  return useQuery({
    queryKey: keys.post(slug ?? "", isAdmin),
    queryFn: () => api<{ post: BlogPost }>(`/api/blog/${encodeURIComponent(slug!)}`),
    select: (d) => d.post,
    enabled: !!slug && !loading,
    retry: (count, err: { status?: number }) => err?.status !== 404 && count < 2,
  });
};

export const useSaveBlogPost = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: BlogPostInput }) =>
      id
        ? api<{ post: BlogPost }>(`/api/blog/${id}`, { method: "PATCH", json: input })
        : api<{ post: BlogPost }>("/api/blog", { method: "POST", json: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useDeleteBlogPost = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/blog/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
