import { useQuery } from "@tanstack/react-query";
import { BREEDS } from "@/data/breeds";
import type { ChickenBreed } from "@/types/breed";

// Breeds are static data bundled with the site (src/data/breeds.ts).
// The hooks keep the react-query shape so pages don't need to change.

export const useBreeds = () =>
  useQuery({
    queryKey: ["breeds"],
    queryFn: async (): Promise<ChickenBreed[]> => [...BREEDS].sort((a, b) => a.name.localeCompare(b.name)),
    staleTime: Infinity,
  });

export const useBreed = (slug: string) =>
  useQuery({
    queryKey: ["breed", slug],
    queryFn: async (): Promise<ChickenBreed | null> => BREEDS.find((b) => b.slug === slug) ?? null,
    enabled: !!slug,
    staleTime: Infinity,
  });
