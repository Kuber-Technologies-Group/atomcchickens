export const formatDate = (dateStr: string): string => {
  return new Date(dateStr).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

export const getExcerpt = (content: string, length = 160): string => {
  const plain = content.replace(/<[^>]+>/g, "");
  return plain.length > length ? plain.slice(0, length).trimEnd() + "…" : plain;
};

/** The date shown to readers: publish date when there is one. */
export const displayDate = (post: { published_at: string | null; created_at: string }) =>
  formatDate(post.published_at ?? post.created_at);
