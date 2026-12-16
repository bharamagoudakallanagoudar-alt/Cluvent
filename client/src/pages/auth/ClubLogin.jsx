import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import CluventLogo from "../../components/brand/CluventLogo.jsx";
import GoogleSignInButton from "../../components/auth/GoogleSignInButton.jsx";
import PolicyLinks from "../../components/legal/PolicyLinks.jsx";
import { AlertCircle, Lock, Mail, ArrowRight, Loader2, Award } from "lucide-react";

export default function ClubLogin() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleGoogleSuccess = () => navigate("/club");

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
      await login({
        email: trimmedEmail,
        password,
        expectedDoor: "club_lead",
      });

      // Requirement 3: Club lead login goes to the club dashboard
      navigate("/club");
    } catch (err) {
      setError(err.message || "Login failed. Please verify your credentials.");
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
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 mb-2">
            <Award className="w-3.5 h-3.5" />
            <span>Club Leadership Portal</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-ink">Club Lead Sign In</h1>
          <p className="text-xs text-muted mt-1">Manage events, schedule halls, and track live attendance</p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="leading-relaxed">{error}</div>
          </div>
        )}

        <div className="mb-5">
          <GoogleSignInButton expectedDoor="club_lead" onSuccess={handleGoogleSuccess} />
          <div className="mt-3"><PolicyLinks /></div>
          {import.meta.env.VITE_GOOGLE_CLIENT_ID && <p className="mt-3 text-center text-[10px] text-muted">Use the Google account already approved for your club lead profile.</p>}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="email">
              Official Email (@bmsce.ac.in)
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
                placeholder="lead.branch21@bmsce.ac.in"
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
                to="/forgot-password?portal=club"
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
                <span>Authenticating...</span>
              </>
            ) : (
              <>
                <span>Sign in as Club Lead</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-line text-center text-xs text-muted space-y-2">
          <div>
            <span>New club lead applicant? </span>
            <Link to="/club/signup" className="text-accent font-semibold hover:underline">
              Apply for lead access
            </Link>
          </div>
          <div>
            <Link to="/login" className="text-muted hover:text-ink text-[11px]">
              Looking for student portal? Click here →
            </Link>
          </div>
        </div>

      </div>
    </div>
  );
}

