import React, { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Lock } from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/contexts/AuthContext";

/** Only allow redirects back into this site. */
const safeNext = (next: string | null) => (next && next.startsWith("/") && !next.startsWith("//") ? next : "/blog");

const AdminLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login, isAdmin, loading } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));

  if (!loading && isAdmin) return <Navigate to={next} replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(email, password);
      toast({ title: "Welcome back!" });
      navigate(next, { replace: true });
    } catch (error) {
      toast({
        title: "Login failed",
        description: error instanceof Error ? error.message : "Please check your details.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <SEO url="/admin/login" title="Admin Login" noIndex />
      <Navigation />
      <main className="flex-1 flex items-center justify-center px-4 pt-32 pb-20">
        <Card className="w-full max-w-md shadow-lg">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 w-12 h-12 rounded-full bg-warmBrown/10 flex items-center justify-center">
              <Lock className="w-5 h-5 text-warmBrown" />
            </div>
            <CardTitle className="text-2xl font-playfair">Admin Login</CardTitle>
            <p className="text-sm text-charcoal/60 font-inter">For managing the blog and gallery.</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="login-email" className="block text-sm font-medium">Email</label>
                <Input id="login-email" type="email" autoComplete="username" value={email}
                  onChange={e => setEmail(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <label htmlFor="login-password" className="block text-sm font-medium">Password</label>
                <Input id="login-password" type="password" autoComplete="current-password" value={password}
                  onChange={e => setPassword(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full bg-warmBrown hover:bg-warmBrown/90 text-white" disabled={submitting}>
                {submitting ? "Logging in…" : "Log In"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
      <Footer />
    </div>
  );
};

export default AdminLogin;
