import React, { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { uploadWithProgress } from "@/lib/api";
import { useSaveBlogPost } from "@/hooks/useBlog";
import type { BlogPost, BlogStatus } from "@/types/blog";
import type { ImageUrls } from "@/types/gallery";
import { assetUrl } from "@/lib/api";

interface BlogPostFormProps {
  post?: BlogPost;
  onClose: () => void;
  onSaved: (post: BlogPost) => void;
}

const BlogPostForm = ({ post, onClose, onSaved }: BlogPostFormProps) => {
  const editMode = !!post;
  const [title, setTitle] = useState(post?.title || "");
  const [content, setContent] = useState(post?.content || "");
  const [imageUrl, setImageUrl] = useState(post?.image_url || "");
  const [isFeatured, setIsFeatured] = useState(post?.is_featured || false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const save = useSaveBlogPost();
  const { toast } = useToast();

  const handleCoverUpload = async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    setUploadPct(0);
    try {
      const { urls } = await uploadWithProgress<{ urls: ImageUrls }>("/api/uploads/image", form, setUploadPct);
      setImageUrl(urls.large);
    } catch (error) {
      toast({ title: "Upload failed", description: (error as Error).message, variant: "destructive" });
    } finally {
      setUploadPct(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = async (status: BlogStatus) => {
    try {
      const { post: saved } = await save.mutateAsync({
        id: post?.id,
        input: { title, content, image_url: imageUrl.trim() || null, is_featured: isFeatured, status },
      });
      toast({
        title: status === "draft" ? "Draft saved" : editMode ? "Post updated" : "Post published",
        description: status === "draft" ? "Only admins can see it." : undefined,
      });
      onSaved(saved);
      onClose();
    } catch (error) {
      toast({ title: "Couldn't save", description: (error as Error).message, variant: "destructive" });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit("published");
  };

  const busy = save.isPending || uploadPct !== null;

  return (
    <Card className="w-full border-0 shadow-none">
      <CardHeader>
        <CardTitle className="text-2xl font-playfair">
          {editMode ? "Edit Post" : "New Post"}
          {post?.status === "draft" && <span className="ml-3 align-middle text-sm font-inter text-warmBrown">(draft)</span>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="post-title" className="block text-sm font-medium mb-1">Title</label>
            <Input id="post-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Post title" minLength={3} required />
          </div>

          <div>
            <span className="block text-sm font-medium mb-1">Cover image <span className="text-charcoal/50">(optional)</span></span>
            {imageUrl ? (
              <div className="relative w-full h-40 rounded-lg overflow-hidden bg-cream">
                <img src={assetUrl(imageUrl)} alt="Cover preview" className="w-full h-full object-cover" />
                <button type="button" onClick={() => setImageUrl("")} aria-label="Remove cover image"
                  className="absolute top-2 right-2 rounded-full bg-black/60 p-1 text-white hover:bg-black/80">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2">
                <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy} className="gap-2">
                  {uploadPct !== null ? <><Loader2 className="h-4 w-4 animate-spin" />Uploading {uploadPct}%</> : <><ImagePlus className="h-4 w-4" />Upload image</>}
                </Button>
                <Input value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="…or paste an image URL" />
              </div>
            )}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleCoverUpload(f); }} />
          </div>

          <div className="flex items-center gap-2">
            <input type="checkbox" id="isFeatured" checked={isFeatured} onChange={e => setIsFeatured(e.target.checked)}
              className="h-4 w-4 text-warmBrown border-gray-300 rounded" />
            <label htmlFor="isFeatured" className="text-sm font-medium">Feature this post at the top</label>
          </div>

          <div>
            <label htmlFor="post-content" className="block text-sm font-medium mb-1">Content</label>
            <Textarea id="post-content" value={content} onChange={e => setContent(e.target.value)}
              placeholder="Write your post content here…" className="min-h-[220px]" required />
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="button" variant="outline" disabled={busy || !title.trim() || !content.trim()}
              onClick={() => submit("draft")}>
              {editMode && post?.status === "published" ? "Unpublish (draft)" : "Save draft"}
            </Button>
            <Button type="submit" className="bg-warmBrown hover:bg-warmBrown/90 text-white" disabled={busy}>
              {save.isPending ? "Saving…" : editMode && post?.status === "published" ? "Update Post" : "Publish"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};

export default BlogPostForm;
