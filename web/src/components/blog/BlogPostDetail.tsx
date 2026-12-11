import { useNavigate } from "react-router-dom";
import { Pencil, Trash2, Share2, Clock, User } from "lucide-react";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { useDeleteBlogPost } from "@/hooks/useBlog";
import { displayDate } from "@/utils/blogUtils";
import type { BlogPost } from "@/types/blog";
import { assetUrl } from "@/lib/api";

interface BlogPostDetailProps {
  post: BlogPost;
  onEdit: (post: BlogPost) => void;
}

const BlogPostDetail = ({ post, onEdit }: BlogPostDetailProps) => {
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const remove = useDeleteBlogPost();

  const handleDelete = async () => {
    try {
      await remove.mutateAsync(post.id);
      toast({ title: "Post deleted" });
      navigate("/blog");
    } catch (error) {
      toast({ title: "Couldn't delete", description: (error as Error).message, variant: "destructive" });
    }
  };

  const handleShare = () => {
    const url = `${window.location.origin}/blog/${post.slug}`;
    if (navigator.share) {
      navigator.share({ title: post.title, url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(url).then(() =>
        toast({ title: "Link copied!", description: "Share it with your friends." })
      );
    }
  };

  return (
    <article>
      {post.status === "draft" && (
        <div className="mb-6 rounded-lg border border-mutedGold/40 bg-mutedGold/10 px-4 py-3 text-sm text-warmBrown">
          This is a <strong>draft</strong>. Only admins can see it until it's published.
        </div>
      )}

      {post.image_url && (
        <div className="w-full h-[360px] overflow-hidden rounded-lg mb-8">
          <img src={assetUrl(post.image_url)} alt={post.title} className="w-full h-full object-cover" />
        </div>
      )}

      <h1 className="font-playfair text-4xl font-bold text-charcoal mb-4">{post.title}</h1>

      <div className="flex items-center gap-4 text-sm text-charcoal/60 mb-8 border-b border-charcoal/10 pb-6">
        <span className="flex items-center gap-1.5"><User className="w-4 h-4" />{post.author_name}</span>
        <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" />{displayDate(post)}</span>
      </div>

      <div className="text-charcoal/80 whitespace-pre-line leading-relaxed text-lg font-inter mb-10">
        {post.content}
      </div>

      <div className="flex items-center justify-between border-t border-charcoal/10 pt-6">
        <Button variant="outline" onClick={handleShare} className="flex items-center gap-2">
          <Share2 className="w-4 h-4" />
          Share
        </Button>
        {isAdmin && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => onEdit(post)}
              className="text-warmBrown border-warmBrown hover:bg-warmBrown hover:text-white">
              <Pencil className="w-4 h-4 mr-1" />
              Edit
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="text-red-500 border-red-500 hover:bg-red-500 hover:text-white">
                  <Trash2 className="w-4 h-4 mr-1" />
                  Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this post?</AlertDialogTitle>
                  <AlertDialogDescription>
                    "{post.title}" will be permanently deleted. This can't be undone.
                    To hide it without deleting, edit it and choose "Unpublish (draft)".
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>
    </article>
  );
};

export default BlogPostDetail;
