import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import CluventLogo from "../../components/brand/CluventLogo.jsx";
import { requestPasswordReset } from "../../api/auth.js";
import { resolveForgotPortalTarget } from "../../utils/passwordResetHelpers.js";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Mail, Send } from "lucide-react";

export default function ForgotPassword() {
  const location = useLocation();
  const portalTarget = resolveForgotPortalTarget(location.search);

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState(null);
  const [rateLimitMessage, setRateLimitMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage("Please enter your official college email address.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setRateLimitMessage(null);
    setSubmittedMessage(null);

    try {
      const res = await requestPasswordReset(trimmedEmail);
      setSubmittedMessage(
        res?.message ||
          "If an eligible account with that email exists, a password reset link has been sent."
      );
    } catch (err) {
      if (err?.status === 429) {
        setRateLimitMessage(
          err?.data?.message ||
            err?.message ||
            "Too many password reset requests. Please try again later."
        );
      } else {
        setErrorMessage(
          err?.data?.message || err?.message || "Unable to process password reset request."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-line bg-card p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <Link
            to="/"
            className="inline-block mb-2 rounded-lg focus-visible:outline-2 focus-visible:outline-accent"
          >
            <CluventLogo height={32} />
          </Link>
          <h1 className="text-xl font-black tracking-tight text-ink">Forgot Password</h1>
          <p className="text-xs text-muted leading-relaxed">
            Enter your official college email address. If your student or club lead account is
            eligible, we will send a single-use password reset link.
          </p>
        </div>

        {submittedMessage && (
          <div
            role="status"
            className="rounded-2xl border tone-success p-4 text-xs flex items-start gap-2.5 leading-relaxed"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>{submittedMessage}</div>
          </div>
        )}

        {rateLimitMessage && (
          <div
            role="alert"
            className="rounded-2xl border tone-warning p-4 text-xs flex items-start gap-2.5 leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>{rateLimitMessage}</div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-2xl border tone-danger p-4 text-xs flex items-start gap-2.5 leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>{errorMessage}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="forgot-email" className="block text-xs font-bold text-ink mb-1.5">
              Official College Email
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-muted absolute left-3.5 top-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="forgot-email"
                type="email"
                required
                disabled={submitting}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@bmsce.ac.in"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-raised text-ink text-xs disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 rounded-xl bg-accent text-onaccent text-xs font-bold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Sending reset link...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Send Reset Link</span>
              </>
            )}
          </button>
        </form>

        <div className="pt-4 border-t border-line flex items-center justify-between gap-2 text-xs">
          <Link
            to={portalTarget.loginPath}
            className="inline-flex items-center gap-1.5 font-bold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{portalTarget.loginLabel}</span>
          </Link>
          {portalTarget.portal !== "club" && (
            <Link
              to="/club/login"
              className="text-muted hover:text-ink font-semibold focus-visible:outline-2 focus-visible:outline-accent rounded"
            >
              Club Lead Login
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
