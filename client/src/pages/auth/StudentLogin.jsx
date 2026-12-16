import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import CluventLogo from "../../components/brand/CluventLogo.jsx";
import GoogleSignInButton from "../../components/auth/GoogleSignInButton.jsx";
import PolicyLinks from "../../components/legal/PolicyLinks.jsx";
import { AlertCircle, Lock, Mail, ArrowRight, Loader2 } from "lucide-react";
import { getPostAuthPath } from "../../utils/roleRoutes.js";

export default function StudentLogin() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const eventParam = searchParams.get("event");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setError("Please enter your official college email.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);

    try {
      const authenticatedUser = await login({
        email: trimmedEmail,
        password,
        expectedDoor: "student",
      });

      navigate(getPostAuthPath(authenticatedUser, { eventParam }));
    } catch (err) {
      setError(err.message || "Login failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = (authenticatedUser) => {
    navigate(getPostAuthPath(authenticatedUser, { eventParam }));
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="glass-panel w-full max-w-md rounded-3xl p-8 shadow-xl border border-line">
        
        <div className="text-center mb-8">
          <Link to="/" className="inline-block mb-4 focus-visible:outline-2 focus-visible:outline-accent rounded">
            <CluventLogo height={32} />
          </Link>
          <h1 className="text-xl font-bold tracking-tight text-ink">Student Sign In</h1>
          <p className="text-xs text-muted mt-1">Access your event registrations and Your Trail</p>
        </div>

        {/* Google Sign-In with @bmsce.ac.in */}
        <div className="mb-6">
          <GoogleSignInButton onSuccess={handleGoogleSuccess} />
          <div className="mt-3"><PolicyLinks /></div>
          {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-line" />
              </div>
              <div className="relative flex justify-center text-[10px] uppercase tracking-wider text-muted font-bold">
                <span className="bg-glass px-3">or continue with password</span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="leading-relaxed">{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="email">
              College Email (@bmsce.ac.in)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name.branch22@bmsce.ac.in"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="block text-xs font-semibold text-ink" htmlFor="password">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent rounded"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-3 rounded-xl bg-accent text-white font-semibold text-xs flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 transition-opacity focus-visible:outline-2 focus-visible:outline-accent"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign in as Student</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-line text-center text-xs text-muted">
          <span>New student at BMSCE? </span>
          <Link to="/signup" className="text-accent font-semibold hover:underline">
            Create an account
          </Link>
        </div>

      </div>
    </div>
  );
}

