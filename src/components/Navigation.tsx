import { useState, useEffect } from 'react';
import { Menu, X, LogOut, ShieldCheck } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const navLinks = [
  { name: "Breeds", href: "/breeds" },
  { name: "Services", href: "/services" },
  { name: "Gallery", href: "/gallery" },
  { name: "Blog", href: "/blog" },
  { name: "About", href: "/about" },
  { name: "Contact", href: "/contact" },
];

const Navigation = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { admin, logout } = useAuth();
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => { setIsMenuOpen(false); }, [location.pathname]);

  const handleLogout = () => { logout(); };

  return (
    <>
      <nav className={`fixed top-0 w-full z-50 transition-all duration-300 ${isScrolled ? 'bg-white/90 backdrop-blur-md shadow-sm' : 'bg-transparent'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            {/* Logo */}
            <div className="flex-shrink-0">
              <Link to="/" className="font-playfair text-2xl font-bold text-primary flex items-center gap-2">
                Atomc<img src="/img/Atomc Kenge.png" alt="Logo" className="w-auto h-9 inline-block" />Chickens
                {/* <img src="/img/Atomc Kenge.png" alt="Logo" className="w-auto h-9 inline-block" /> */}
              </Link>
            </div>

            {/* Desktop nav */}
            <div className="hidden md:flex md:items-center md:space-x-8">
              {navLinks.map(link => (
                <Link
                  key={link.name}
                  to={link.href}
                  className={`font-inter transition-colors duration-200 ${location.pathname.startsWith(link.href) && link.href !== '/' ? 'text-primary font-medium' : 'text-charcoal/80 hover:text-primary'}`}
                >
                  {link.name}
                </Link>
              ))}
              {admin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="rounded-full w-10 h-10 p-0" aria-label="Admin menu">
                      <ShieldCheck className="h-5 w-5 text-warmBrown" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem disabled className="text-sm">Signed in as {admin.name}</DropdownMenuItem>
                    <DropdownMenuItem onClick={handleLogout}>
                      <LogOut className="mr-2 h-4 w-4" />Logout
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {/* Mobile burger */}
            <div className="md:hidden">
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="inline-flex items-center justify-center p-2 rounded-md text-charcoal hover:text-primary hover:bg-cream focus:outline-none"
              >
                {isMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </button>
            </div>
          </div>

          {/* Mobile menu */}
          {isMenuOpen && (
            <div className="md:hidden absolute top-16 inset-x-0 bg-white/95 backdrop-blur-md shadow-lg">
              <div className="px-4 pt-2 pb-4 space-y-1">
                {navLinks.map(link => (
                  <Link
                    key={link.name}
                    to={link.href}
                    className="block px-3 py-2 text-charcoal/80 hover:text-primary hover:bg-cream font-inter rounded-md"
                  >
                    {link.name}
                  </Link>
                ))}
                {admin && (
                  <div className="pt-2 flex items-center justify-between px-3 py-2">
                    <span className="text-sm font-medium">Admin: {admin.name}</span>
                    <Button variant="ghost" size="sm" onClick={handleLogout} className="text-red-500 hover:text-red-700">
                      <LogOut className="h-4 w-4 mr-1" />Logout
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </nav>

    </>
  );
};

export default Navigation;
