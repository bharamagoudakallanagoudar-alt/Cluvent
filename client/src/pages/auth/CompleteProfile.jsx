import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import CluventLogo from "../../components/brand/CluventLogo.jsx";
import {
  ALLOWED_BRANCHES,
  ALLOWED_SECTIONS,
  isValidUsn,
  normalizeUsn,
} from "../../constants/academic.js";
import { AlertCircle, GraduationCap, ArrowRight, Loader2, BookOpen, Layers } from "lucide-react";

export default function CompleteProfile() {
  const { user, completeProfile } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    usn: user?.rollNo || "",
    branch: user?.branch || "CSE",
    year: user?.year ? String(user.year) : "1",
    section: user?.section || "A",
  });

  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  // If student profile is already complete, redirect to dashboard
  useEffect(() => {
    if (user && user.role === "student" && user.profileComplete) {
      navigate("/student", { replace: true });
    }
  }, [user, navigate]);

  // Update pre-filled values when user data loads or changes
  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        usn: prev.usn || user.rollNo || "",
        branch: prev.branch || user.branch || "CSE",
        year: prev.year || (user.year ? String(user.year) : "1"),
        section: prev.section || user.section || "A",
      }));
    }
  }, [user]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "usn") {
      setFormData((prev) => ({ ...prev, usn: value.toUpperCase() }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const trimmedUsn = normalizeUsn(formData.usn);
    if (!trimmedUsn) {
      setError("USN / Roll No is required.");
      return;
    }

    if (!isValidUsn(trimmedUsn)) {
      setError("Please enter a valid BMSCE USN (e.g., 1BM23CS001).");
      return;
    }

    setLoading(true);

    try {
      await completeProfile({
        usn: trimmedUsn,
        branch: formData.branch,
        year: Number(formData.year),
        section: formData.section.toUpperCase().trim(),
      });

      // Navigate to student dashboard upon completion
      navigate("/student", { replace: true });
    } catch (err) {
      setError(err.message || "Failed to update profile. Please check your information.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-12">
      <div className="glass-panel w-full max-w-lg rounded-3xl p-8 shadow-xl border border-line">
        <div className="text-center mb-8">
          <Link
            to="/"
            className="inline-block mb-4 focus-visible:outline-2 focus-visible:outline-accent rounded"
          >
            <CluventLogo height={32} />
          </Link>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/10 border border-accent/20 text-accent text-[11px] font-bold uppercase tracking-wider mb-2">
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Profile Completion</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Complete Your Academic Profile</h1>
          <p className="text-xs text-muted mt-1 max-w-sm mx-auto leading-relaxed">
            One-time setup to enable event registration, activity points ledger, and verified certificates.
          </p>
        </div>

        {error && (
          <div
            data-testid="complete-profile-error"
            className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2.5 animate-fadeIn"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="leading-relaxed">{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="usn">
              BMSCE USN / Roll No
            </label>
            <div className="relative">
              <BookOpen className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                id="usn"
                name="usn"
                type="text"
                required
                placeholder="1BM23CS001"
                value={formData.usn}
                onChange={handleChange}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs uppercase placeholder:normal-case font-mono focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
            <p className="text-[10px] text-muted mt-1">Must match standard format: e.g. 1BM22CS089</p>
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
              <label className="block text-xs font-semibold text-ink mb-1.5" htmlFor="section">
                Section
              </label>
              <div className="relative">
                <Layers className="w-4 h-4 text-muted absolute left-3 top-3 pointer-events-none" />
                <select
                  id="section"
                  name="section"
                  value={formData.section}
                  onChange={handleChange}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-line bg-glass text-ink text-xs focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {ALLOWED_SECTIONS.map((sec) => (
                    <option key={sec} value={sec}>
                      Sec {sec}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            data-testid="complete-profile-submit"
            className="w-full mt-6 py-3 px-4 rounded-xl bg-accent text-accent-contrast font-bold text-xs shadow-md hover:bg-accent-hover transition flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Profile...</span>
              </>
            ) : (
              <>
                <span>Save & Continue to Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
