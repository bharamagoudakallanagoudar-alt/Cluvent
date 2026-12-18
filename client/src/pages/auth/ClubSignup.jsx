import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import CluventLogo from "../../components/brand/CluventLogo.jsx";
import PolicyConsentCheckbox from "../../components/legal/PolicyConsentCheckbox.jsx";
import { AlertCircle, Lock, Mail, User, ArrowRight, Loader2, Award, Clock } from "lucide-react";

export default function ClubSignup() {
  const { register } = useAuth();

  const [formData, setFormData] = useState({
    name: "",
    requestedClubName: "",
    email: "",
    password: "",
    branch: "CSE",
    year: "3",
    rollNo: "",
  });

  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pendingApproval, setPendingApproval] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const email = formData.email.trim().toLowerCase();
    if (!email) {
      setError("Email is required.");
      return;
    }

    if (!formData.name.trim()) {
      setError("Full name is required.");
      return;
    }

    const requestedClubName = formData.requestedClubName.trim().normalize("NFKC").replace(/\s+/g, " ");
    if (!requestedClubName || requestedClubName.length > 100 || /<[^>]*>|[<>]/.test(requestedClubName)) {
      setError("Club name must be 1–100 characters and cannot contain HTML.");
      return;
    }

    if (formData.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setLoading(true);

    try {
      const data = await register({
        name: formData.name.trim(),
        requestedClubName,
        email,
        password: formData.password,
        role: "club_lead",
        branch: formData.branch,
        year: Number(formData.year),
        rollNo: formData.rollNo.trim() || undefined,
        consentAccepted,
      });

      // Club lead signup response has accountStatus "pending"
      if (data?.user?.accountStatus === "pending" || data?.message) {
        setPendingApproval(true);
      }
    } catch (err) {
      setError(err.message || "Registration failed. Please check your details.");
    } finally {
      setLoading(false);
    }
  };

  if (pendingApproval) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
        <div className="glass-panel w-full max-w-md rounded-3xl p-8 shadow-xl border border-line text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto mb-4 border border-amber-500/20">
            <Clock className="w-6 h-6 animate-pulse" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-ink">Application Submitted</h2>
          <div className="mt-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
            Account Status: Pending Administrative Approval
          </div>
          <p className="mt-3 text-xs text-muted leading-relaxed">
            Your Club Lead account has been created and queued for Faculty Admin verification. You will be notified once administrator approval is granted.
          </p>
          <div className="mt-6 pt-6 border-t border-line">
            <Link
              to="/club/login"
              className="inline-block px-5 py-2.5 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-95"
            >
              Back to Club Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-12">
      <div className="glass-panel w-full max-w-lg rounded-3xl p-8 shadow-xl border border-line">
        
        <div className="text-center mb-8">
          <Link to="/" className="inline-block mb-4 focus-visible:outline-2 focus-visible:outline-accent rounded">
            <CluventLogo height={32} />
          </Link>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 mb-2">
            <Award className="w-3.5 h-3.5" />
            <span>Club Lead Onboarding</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-ink">Club Lead Application</h1>
          <p className="text-xs text-muted mt-1">
            Accounts require administrative approval before scheduling privileges are granted.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="leading-relaxed">{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <PolicyConsentCheckbox checked={consentAccepted} onChange={setConsentAccepted} />
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="name">
              Full Name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                id="name"
                name="name"
                type="text"
                required
                value={formData.name}
                onChange={handleChange}
                placeholder="Rohan Kulkarni"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="requestedClubName">
              Club name
            </label>
            <input
              id="requestedClubName"
              name="requestedClubName"
              type="text"
              required
              minLength={1}
              maxLength={100}
              value={formData.requestedClubName}
              onChange={handleChange}
              placeholder="e.g. Robotics Club"
              className="w-full px-4 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
            />
            <p className="mt-1 text-[11px] text-muted">The club is created only after an administrator approves this request.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="email">
              College Email (@bmsce.ac.in)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                id="email"
                name="email"
                type="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="rohan.cs21@bmsce.ac.in"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="password">
              Password (min. 8 characters)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                id="password"
                name="password"
                type="password"
                required
                value={formData.password}
                onChange={handleChange}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="branch">
                Branch
              </label>
              <select
                id="branch"
                name="branch"
                value={formData.branch}
                onChange={handleChange}
                className="w-full px-3 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs"
              >
                <option value="CSE">CSE</option>
                <option value="ISE">ISE</option>
                <option value="AIML">AIML</option>
                <option value="ECE">ECE</option>
                <option value="EEE">EEE</option>
                <option value="MECH">MECH</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="year">
                Year
              </label>
              <select
                id="year"
                name="year"
                value={formData.year}
                onChange={handleChange}
                className="w-full px-3 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs"
              >
                <option value="2">2nd Year</option>
                <option value="3">3rd Year</option>
                <option value="4">4th Year</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="rollNo">
                USN (Optional)
              </label>
              <input
                id="rollNo"
                name="rollNo"
                type="text"
                value={formData.rollNo}
                onChange={handleChange}
                placeholder="1BM21CS044"
                className="w-full px-3 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-3 rounded-xl bg-accent text-white font-semibold text-xs flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 transition-opacity"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Submitting application...</span>
              </>
            ) : (
              <>
                <span>Submit Lead Application</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-line text-center text-xs text-muted">
          <span>Already approved as club lead? </span>
          <Link to="/club/login" className="text-accent font-semibold hover:underline">
            Sign in here
          </Link>
        </div>

      </div>
    </div>
  );
}

