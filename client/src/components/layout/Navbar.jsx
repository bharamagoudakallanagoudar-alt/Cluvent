import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useTheme } from "../../context/ThemeContext.jsx";
import CluventLogo from "../brand/CluventLogo.jsx";
import RoleDropdown from "./RoleDropdown.jsx";
import { LogOut, Menu, Moon, Sun, User, X } from "lucide-react";

const LOGIN_ITEMS = [
  { label: "Student", to: "/login" },
  { label: "Club lead", to: "/club/login" },
  { label: "Admin", to: "/admin/login" },
];

const SIGNUP_ITEMS = [
  { label: "Student", to: "/signup" },
  { label: "Club", to: "/club/signup" },
];

function PointsBadge({ user, loading, compact = false }) {
  if (loading || user?.role !== "student" || !Number.isFinite(user.pointsTotal)) return null;

  return (
    <div
      data-testid="nav-points"
      aria-label={`${user.pointsTotal} activity points`}
      className={`inline-flex shrink-0 items-baseline gap-1 rounded-xl border border-line bg-glass px-2.5 py-1.5 tabular-nums ${compact ? "" : "min-h-11"}`}
    >
      <span data-testid="nav-points-total" className="text-sm font-bold text-accent">
        {user.pointsTotal}
      </span>
      <span className="text-[10px] font-medium text-muted">points</span>
    </div>
  );
}

export default function Navbar() {
  const { user, isAuthenticated, loading, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleProfileClick = () => {
    if (!user) return;
    if (user.role === "student") navigate("/student");
    else if (user.role === "club_lead") navigate("/club");
    else if (user.role === "admin") navigate("/admin");
    else if (user.role === "proctor") navigate("/proctor");
  };

  const isProctor = isAuthenticated && user?.role === "proctor";
  const isClubLead = isAuthenticated && user?.role === "club_lead";
  const isGuest = !loading && !isAuthenticated;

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
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      }
    } else if (href.startsWith("/")) {
      navigate(href);
    }
  };

  const handleLogout = () => {
    setMobileMenuOpen(false);
    logout();
  };

  return (
    <header className="sticky top-0 z-40 w-full glass-panel transition-colors duration-200">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-2 px-3 sm:px-6 xl:px-8">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-accent"
          aria-label="Cluvent Home"
        >
          <CluventLogo height={28} />
        </Link>

        <nav aria-label="Main navigation" className="hidden min-w-0 flex-1 items-center justify-center gap-3 text-sm font-medium xl:flex">
          {navLinks.map((link) => (
            <button
              key={link.label}
              type="button"
              onClick={() => handleNavClick(link.href)}
              className="rounded px-1 text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              {link.label}
            </button>
          ))}
        </nav>

        <div className="ml-auto hidden shrink-0 items-center gap-2 xl:flex">
          <PointsBadge user={user} loading={loading} />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:bg-glass hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
          >
            {isDark ? <Sun className="h-4 w-4 text-accent" /> : <Moon className="h-4 w-4 text-accent" />}
          </button>

          {isGuest ? (
            <>
              <RoleDropdown label="Log in" items={LOGIN_ITEMS} />
              <RoleDropdown
                label="Sign up"
                items={SIGNUP_ITEMS}
                triggerClassName="border-transparent bg-accent text-white hover:border-transparent"
              />
            </>
          ) : isAuthenticated ? (
            <>
              <button
                type="button"
                onClick={handleProfileClick}
                className="inline-flex min-h-11 max-w-56 items-center gap-2 rounded-xl border border-line bg-glass px-3 text-xs font-semibold transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                title="Open Dashboard"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-white">
                  {user?.name ? user.name[0].toUpperCase() : <User className="h-3 w-3" />}
                </span>
                <span className="max-w-[120px] truncate">{user?.name || "Dashboard"}</span>
                <span className="shrink-0 rounded bg-muted/20 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-muted">
                  {user?.role === "club_lead" ? "Lead" : user?.role}
                </span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line transition-colors hover:text-rose-500 focus-visible:outline-2 focus-visible:outline-accent"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : null}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 xl:hidden">
          <PointsBadge user={user} loading={loading} compact />
          {isGuest && <RoleDropdown label="Log in" items={LOGIN_ITEMS} />}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-accent max-[399px]:hidden"
          >
            {isDark ? <Sun className="h-4 w-4 text-accent" /> : <Moon className="h-4 w-4 text-accent" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="w-full border-t border-line glass-panel px-4 py-4 xl:hidden">
          <div className="mb-2 flex justify-end min-[400px]:hidden">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-xs font-semibold text-muted focus-visible:outline-2 focus-visible:outline-accent"
            >
              {isDark ? <Sun className="h-4 w-4 text-accent" /> : <Moon className="h-4 w-4 text-accent" />}
              Theme
            </button>
          </div>
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <button
                key={link.label}
                type="button"
                onClick={() => handleNavClick(link.href)}
                className="min-h-11 rounded-lg px-2 text-left text-sm font-medium text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="mt-3 border-t border-line pt-3">
            {isGuest ? (
              <RoleDropdown
                label="Sign up"
                items={SIGNUP_ITEMS}
                onSelect={() => setMobileMenuOpen(false)}
                triggerClassName="w-full justify-between bg-accent text-white hover:border-transparent"
                menuClassName="left-0 right-0"
              />
            ) : isAuthenticated ? (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleProfileClick}
                  className="flex min-h-11 w-full items-center justify-between rounded-xl border border-line bg-glass px-3 text-left text-xs font-semibold focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span className="min-w-0 truncate">Dashboard ({user?.name})</span>
                  <span className="ml-2 shrink-0 text-[10px] font-bold uppercase text-accent">{user?.role}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-11 w-full rounded-xl px-3 text-left text-xs font-semibold text-rose-500 hover:bg-glass focus-visible:outline-2 focus-visible:outline-accent"
                >
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </header>
  );
}
