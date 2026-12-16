import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import CluventLogo from "../../components/brand/CluventLogo.jsx";
import GoogleSignInButton from "../../components/auth/GoogleSignInButton.jsx";
import PolicyLinks from "../../components/legal/PolicyLinks.jsx";
import { AlertCircle, Lock, Mail, ArrowRight, Loader2, ShieldCheck } from "lucide-react";

export default function AdminLogin() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleGoogleSuccess = () => navigate("/admin");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError("Invalid credentials.");
      return;
    }

    setLoading(true);

    try {
      await login({
        email: trimmedEmail,
        password,
        expectedDoor: "admin",
      });

      // Admin login goes directly to admin dashboard
      navigate("/admin");
    } catch {
      // Security rule: On /admin/login show only "Invalid credentials"
      // and never reveal whether an account exists or which role was expected
      setError("Invalid credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="glass-panel w-full max-w-md rounded-3xl p-8 shadow-xl border border-line">
        
        <div className="text-center mb-8">
          <Link to="/" className="inline-block mb-4 focus-visible:outline-2 focus-visible:outline-accent rounded">
            <CluventLogo height={32} />
          </Link>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Authorized Administration</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-ink">Admin Sign In</h1>
          <p className="text-xs text-muted mt-1">Institutional event governance & venue controls</p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="leading-relaxed font-medium">{error}</div>
          </div>
        )}

        <div className="mb-5">
          <GoogleSignInButton expectedDoor="admin" onSuccess={handleGoogleSuccess} />
          <div className="mt-3"><PolicyLinks /></div>
          {import.meta.env.VITE_GOOGLE_CLIENT_ID && <p className="mt-3 text-center text-[10px] text-muted">Only a pre-existing admin account linked to this Google email can continue.</p>}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="admin-email">
              Institutional Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@bmsce.ac.in"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="admin-password">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-3 px-4 rounded-xl font-semibold text-xs text-white bg-accent hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Authenticating...</span>
              </>
            ) : (
              <>
                <span>Sign In to Console</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-8 pt-4 border-t border-line text-center">
          <p className="text-[11px] text-muted">
            Institutional access is monitored. All activities are recorded in immutable audit logs.
          </p>
        </div>

      </div>
    </div>
  );
}

