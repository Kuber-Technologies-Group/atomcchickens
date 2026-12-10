import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { useAuth } from "@/contexts/AuthContext";
import BlogHeader from "@/components/blog/BlogHeader";
import SEO from "@/components/SEO";
import BlogGrid from "@/components/blog/BlogGrid";
import BlogFormModal from "@/components/blog/BlogFormModal";
import { useBlogPosts } from "@/hooks/useBlog";
import type { BlogPost } from "@/types/blog";

const Blog = () => {
  const [showPostForm, setShowPostForm] = useState(false);
  const { isAdmin } = useAuth();
  const { data: posts = [], isLoading, isError } = useBlogPosts();
  const navigate = useNavigate();

  const handleReadMore = (post: BlogPost) => navigate(`/blog/${post.slug}`);

  return (
    <div className="min-h-screen bg-white">
      <SEO
        url="/blog"
        title="Blog — Poultry Farming Insights"
        description="Expert articles on exotic chicken breeds, poultry farming tips, breed comparisons, and farming insights from the team at Atomc Chickens, Bulawayo Zimbabwe."
      />
      <Navigation />
      <BlogHeader />
      {isError ? (
        <p className="py-24 text-center text-charcoal/70">Couldn't load posts right now. Please try again shortly.</p>
      ) : (
        <BlogGrid
          posts={posts}
          loading={isLoading}
          isAdmin={isAdmin}
          onShowPostForm={() => setShowPostForm(true)}
          onReadMore={handleReadMore}
        />
      )}
      <BlogFormModal
        showPostForm={showPostForm}
        editingPost={null}
        onClose={() => setShowPostForm(false)}
        onSaved={(post) => navigate(`/blog/${post.slug}`)}
      />
      <Footer />
    </div>
  );
};

export default Blog;
