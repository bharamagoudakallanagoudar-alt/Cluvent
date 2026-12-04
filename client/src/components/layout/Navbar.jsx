import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useTheme } from "../../context/ThemeContext.jsx";
import CluventLogo from "../brand/CluventLogo.jsx";
import { Sun, Moon, User, LogOut, Menu, X } from "lucide-react";

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleProfileClick = () => {
    if (!user) return;
    if (user.role === "student") {
      navigate("/student");
    } else if (user.role === "club_lead") {
      navigate("/club");
    } else if (user.role === "admin") {
      navigate("/admin");
    } else if (user.role === "proctor") {
      navigate("/proctor");
    }
  };

  const isProctor = isAuthenticated && user?.role === "proctor";
  const isClubLead = isAuthenticated && user?.role === "club_lead";

  const navLinks = isProctor
    ? [{ label: "Proctor Dashboard", href: "/proctor" }]
    : isClubLead
    ? [
        { label: "Club Dashboard", href: "/club" },
        { label: "Events", href: "/#events" },
        { label: "Clubs", href: "/#clubs" },
        { label: "News", href: "/#news" },
      ]
    : [
        { label: "Events", href: "/#events" },
        { label: "Clubs", href: "/#clubs" },
        { label: "News", href: "/#news" },
        { label: "Verify certificate", href: "/#verify" },
        { label: "Why Cluvent", href: "/#why-cluvent" },
      ];

  const handleNavClick = (href) => {
    setMobileMenuOpen(false);
    if (href.startsWith("/#")) {
      const id = href.replace("/#", "");
      if (location.pathname !== "/") {
        navigate(href);
      } else {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: "smooth" });
        }
      }
    } else if (href.startsWith("/")) {
      navigate(href);
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full glass-panel transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        
        {/* Brand Lockup */}
        <Link
          to="/"
          className="flex items-center gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-accent rounded-lg"
          aria-label="Cluvent Home"
        >
          <CluventLogo height={28} />
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
          {navLinks.map((link) => (
            <button
              key={link.label}
              onClick={() => handleNavClick(link.href)}
              className="whitespace-nowrap shrink-0 text-muted hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-accent rounded px-1"
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Actions (Theme Toggle + Auth State) */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            className="p-2 rounded-xl text-muted hover:text-ink hover:bg-glass border border-line focus-visible:outline-2 focus-visible:outline-accent transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4 text-accent" /> : <Moon className="w-4 h-4 text-accent" />}
          </button>

          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleProfileClick}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-line bg-glass hover:border-accent text-xs font-semibold focus-visible:outline-2 focus-visible:outline-accent transition-colors"
                title="Open Dashboard"
              >
                <div className="w-6 h-6 rounded-full bg-accent text-white flex items-center justify-center font-bold text-[10px]">
                  {user?.name ? user.name[0].toUpperCase() : <User className="w-3 h-3" />}
                </div>
                <span className="max-w-[120px] truncate">{user?.name || "Dashboard"}</span>
                <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted/20 text-muted">
                  {user?.role === "club_lead" ? "Lead" : user?.role}
                </span>
              </button>

              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                className="p-2 rounded-xl border border-line hover:border-line hover:text-rose-500 focus-visible:outline-2 focus-visible:outline-accent transition-colors"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="whitespace-nowrap px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent rounded-lg transition-colors"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="whitespace-nowrap px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-accent text-white hover:opacity-95 shadow-sm focus-visible:outline-2 focus-visible:outline-accent transition-opacity"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Hamburger Button */}
        <div className="flex lg:hidden items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-xl border border-line text-muted"
          >
            {isDark ? <Sun className="w-4 h-4 text-accent" /> : <Moon className="w-4 h-4 text-accent" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            className="p-2 rounded-xl border border-line text-muted hover:text-ink"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-line glass-panel px-4 py-4 space-y-3">
          <nav className="flex flex-col space-y-2">
            {navLinks.map((link) => (
              <button
                key={link.label}
                onClick={() => handleNavClick(link.href)}
                className="text-left text-sm font-medium py-1 text-muted hover:text-ink"
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="pt-3 border-t border-line">
            {isAuthenticated ? (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleProfileClick();
                  }}
                  className="w-full text-left py-2 px-3 rounded-xl bg-glass border border-line text-xs font-semibold flex items-center justify-between"
                >
                  <span>Dashboard ({user?.name})</span>
                  <span className="text-[10px] uppercase font-bold text-accent">{user?.role}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="w-full text-left py-2 px-3 rounded-xl text-xs font-semibold text-rose-500 hover:bg-glass"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-center py-2 text-xs font-semibold border border-line rounded-xl"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-center py-2 text-xs font-semibold bg-accent text-white rounded-xl"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

