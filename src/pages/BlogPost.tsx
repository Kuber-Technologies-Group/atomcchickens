import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import BlogPostDetail from "@/components/blog/BlogPostDetail";
import BlogFormModal from "@/components/blog/BlogFormModal";
import SEO from "@/components/SEO";
import { useBlogPost } from "@/hooks/useBlog";

const BlogPost = () => {
  const [editing, setEditing] = useState(false);
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { data: post, isLoading, isError } = useBlogPost(slug);

  // Old "title-<uuid>" links resolve on the server; switch the address bar to the canonical slug.
  if (post && slug && post.slug !== slug) {
    return <Navigate to={`/blog/${post.slug}`} replace />;
  }

  return (
    <div className="min-h-screen bg-white">
      {post && (
        <SEO
          url={`/blog/${post.slug}`}
          title={post.title}
          description={post.excerpt || post.content.slice(0, 160)}
          image={post.image_url || undefined}
          type="article"
          publishedTime={post.published_at ?? post.created_at}
          modifiedTime={post.updated_at}
          author={post.author_name}
          noIndex={post.status === "draft"}
        />
      )}
      <Navigation />

      <div className="py-32 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <Button onClick={() => navigate("/blog")} variant="ghost" className="mb-8 text-warmBrown">
            ← Back to Blog
          </Button>

          {isLoading ? (
            <div className="flex justify-center items-center h-64">
              <Loader2 className="h-10 w-10 animate-spin text-warmBrown" />
            </div>
          ) : post && !isError ? (
            <BlogPostDetail post={post} onEdit={() => setEditing(true)} />
          ) : (
            <div className="text-center py-12">
              <h2 className="text-2xl font-playfair mb-4">Post not found</h2>
              <Button onClick={() => navigate("/blog")} className="bg-warmBrown hover:bg-warmBrown/90 text-white">
                Return to Blog
              </Button>
            </div>
          )}
        </div>
      </div>

      <BlogFormModal
        showPostForm={editing}
        editingPost={post ?? null}
        onClose={() => setEditing(false)}
        onSaved={() => setEditing(false)}
      />

      <Footer />
    </div>
  );
};

export default BlogPost;
