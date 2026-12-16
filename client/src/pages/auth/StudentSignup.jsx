import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import CluventLogo from "../../components/brand/CluventLogo.jsx";
import GoogleSignInButton from "../../components/auth/GoogleSignInButton.jsx";
import PolicyConsentCheckbox from "../../components/legal/PolicyConsentCheckbox.jsx";
import { ALLOWED_BRANCHES } from "../../constants/academic.js";
import { AlertCircle, Lock, Mail, User, ArrowRight, Loader2, GraduationCap } from "lucide-react";

export default function StudentSignup() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    branch: "CSE",
    year: "1",
    rollNo: "",
  });

  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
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

    if (formData.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setLoading(true);

    try {
      await register({
        name: formData.name.trim(),
        email,
        password: formData.password,
        role: "student",
        branch: formData.branch,
        year: Number(formData.year),
        rollNo: formData.rollNo.trim() || undefined,
        consentAccepted,
      });

      // Active on signup -> navigates home
      navigate("/");
    } catch (err) {
      setError(err.message || "Registration failed. Please check your details.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = (authenticatedUser) => {
    if (authenticatedUser?.role === "student" && authenticatedUser?.profileComplete === false) {
      navigate("/complete-profile");
    } else {
      navigate("/");
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-12">
      <div className="glass-panel w-full max-w-lg rounded-3xl p-8 shadow-xl border border-line">
        
        <div className="text-center mb-8">
          <Link to="/" className="inline-block mb-4 focus-visible:outline-2 focus-visible:outline-accent rounded">
            <CluventLogo height={32} />
          </Link>
          <h1 className="text-xl font-bold tracking-tight text-ink">Student Registration</h1>
          <p className="text-xs text-muted mt-1">Register with your official BMSCE student email address</p>
        </div>

        {/* Google Sign-In Option */}
        <div className="mb-6">
          <GoogleSignInButton consentAccepted={consentAccepted} onSuccess={handleGoogleSuccess} />
          {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-line" />
              </div>
              <div className="relative flex justify-center text-[10px] uppercase tracking-wider text-muted font-bold">
                <span className="bg-glass px-3">or register with password</span>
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
                placeholder="Aarav Sharma"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="email">
              College Email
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
                placeholder="student.cs22@bmsce.ac.in"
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
                Department / Branch
              </label>
              <select
                id="branch"
                name="branch"
                value={formData.branch}
                onChange={handleChange}
                className="w-full px-3 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
              >
                {ALLOWED_BRANCHES.map((b) => (
                  <option key={b} value={b}>
                    {b === "OTHER" ? "Other" : b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="year">
                Academic Year
              </label>
              <select
                id="year"
                name="year"
                value={formData.year}
                onChange={handleChange}
                className="w-full px-3 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
              >
                <option value="1">1st Year</option>
                <option value="2">2nd Year</option>
                <option value="3">3rd Year</option>
                <option value="4">4th Year</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="rollNo">
                USN / Roll No (Optional)
              </label>
              <div className="relative">
                <GraduationCap className="w-4 h-4 text-muted absolute left-3 top-3" />
                <input
                  id="rollNo"
                  name="rollNo"
                  type="text"
                  value={formData.rollNo}
                  onChange={handleChange}
                  placeholder="1BM22CS001"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs font-mono focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-4 py-3 rounded-xl bg-accent text-white font-semibold text-xs flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 transition-opacity focus-visible:outline-2 focus-visible:outline-accent"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Creating account...</span>
              </>
            ) : (
              <>
                <span>Complete Registration</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-line text-center text-xs text-muted">
          <span>Already registered? </span>
          <Link to="/login" className="text-accent font-semibold hover:underline">
            Sign in
          </Link>
        </div>

      </div>
    </div>
  );
}

