import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import CluventLogo from "../../components/brand/CluventLogo.jsx";
import { confirmPasswordReset } from "../../api/auth.js";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  evaluatePasswordPolicy,
  extractResetTokenFromHash,
} from "../../utils/passwordResetHelpers.js";
import { AlertCircle, Check, CheckCircle2, KeyRound, Loader2, Lock } from "lucide-react";

export default function ResetPassword() {
  const location = useLocation();

  const [resetToken, setResetToken] = useState(() =>
    typeof window !== "undefined" ? extractResetTokenFromHash(window.location.hash) : null
  );
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [touched, setTouched] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [tokenInvalidError, setTokenInvalidError] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawHash = window.location.hash || location.hash || "";
    const extracted = extractResetTokenFromHash(rawHash);
    if (extracted) {
      setResetToken(extracted);
      setTokenInvalidError(false);
      setSuccessMessage(null);
      setErrorMessage(null);
      setPassword("");
      setConfirmPassword("");
      setTouched(false);
    }
    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`
      );
    }
  }, [location.hash]);

  const policy = evaluatePasswordPolicy(password, confirmPassword);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setTouched(true);
    setErrorMessage(null);

    if (!resetToken) {
      setTokenInvalidError(true);
      setErrorMessage("Missing or invalid password reset token. Please request a new link.");
      return;
    }

    if (!policy.valid) {
      setErrorMessage(policy.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await confirmPasswordReset({ token: resetToken, password });
      setResetToken(null);
      setPassword("");
      setConfirmPassword("");
      setSuccessMessage(
        res?.message || "Password has been reset successfully. Please sign in with your new password."
      );
    } catch (err) {
      const msg = err?.data?.message || err?.message || "Unable to reset password.";
      if (err?.status === 400 && /invalid or expired/i.test(msg)) {
        setTokenInvalidError(true);
      }
      setErrorMessage(msg);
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
          <h1 className="text-xl font-black tracking-tight text-ink">Set New Password</h1>
          <p className="text-xs text-muted leading-relaxed">
            Choose a strong new password ({PASSWORD_MIN_LENGTH} to {PASSWORD_MAX_LENGTH} characters).
          </p>
        </div>

        {successMessage ? (
          <div className="space-y-4">
            <div
              role="status"
              className="rounded-2xl border tone-success p-4 text-xs flex items-start gap-2.5 leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>{successMessage}</div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Link
                to="/login"
                className="px-4 py-2.5 rounded-xl bg-accent text-onaccent text-xs font-bold text-center hover:opacity-95 focus-visible:outline-2 focus-visible:outline-accent"
              >
                Student Sign In
              </Link>
              <Link
                to="/club/login"
                className="px-4 py-2.5 rounded-xl border border-line bg-raised text-ink text-xs font-bold text-center hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
              >
                Club Lead Sign In
              </Link>
            </div>
          </div>
        ) : !resetToken || tokenInvalidError ? (
          <div className="space-y-4">
            <div
              role="alert"
              className="rounded-2xl border tone-danger p-4 text-xs flex items-start gap-2.5 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                {errorMessage ||
                  "Invalid or missing password reset token. Reset links expire automatically and can only be used once."}
              </div>
            </div>
            <Link
              to="/forgot-password"
              className="block w-full py-3 px-4 rounded-xl bg-accent text-onaccent text-xs font-bold text-center hover:opacity-95 focus-visible:outline-2 focus-visible:outline-accent"
            >
              Request a New Reset Link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div
                role="alert"
                className="rounded-2xl border tone-danger p-3.5 text-xs flex items-start gap-2.5 leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>{errorMessage}</div>
              </div>
            )}

            <div>
              <label htmlFor="reset-password" className="block text-xs font-bold text-ink mb-1.5">
                New Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-muted absolute left-3.5 top-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="reset-password"
                  type="password"
                  required
                  disabled={submitting}
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  maxLength={PASSWORD_MAX_LENGTH}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (!touched) setTouched(true);
                  }}
                  placeholder="At least 8 characters"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-raised text-ink text-xs disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="block text-xs font-bold text-ink mb-1.5"
              >
                Confirm New Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-muted absolute left-3.5 top-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="reset-confirm-password"
                  type="password"
                  required
                  disabled={submitting}
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  maxLength={PASSWORD_MAX_LENGTH}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (!touched) setTouched(true);
                  }}
                  placeholder="Re-enter password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-line bg-raised text-ink text-xs disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
            </div>

            {/* Password strength & policy hints */}
            <div className="rounded-2xl border border-line bg-raised p-3.5 space-y-2 text-[11px]">
              <div
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-bold text-[10px] ${policy.strengthTone}`}
              >
                {policy.strengthLabel}
              </div>
              <ul className="space-y-1 text-muted">
                <li className="flex items-center gap-1.5">
                  <Check
                    className={`w-3.5 h-3.5 shrink-0 ${
                      policy.minLengthOk ? "text-emerald-500" : "text-muted"
                    }`}
                    aria-hidden="true"
                  />
                  <span>At least {PASSWORD_MIN_LENGTH} characters</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Check
                    className={`w-3.5 h-3.5 shrink-0 ${
                      policy.maxLengthOk ? "text-emerald-500" : "text-rose-500"
                    }`}
                    aria-hidden="true"
                  />
                  <span>At most {PASSWORD_MAX_LENGTH} characters</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Check
                    className={`w-3.5 h-3.5 shrink-0 ${
                      policy.matches ? "text-emerald-500" : "text-muted"
                    }`}
                    aria-hidden="true"
                  />
                  <span>Passwords match</span>
                </li>
              </ul>
              {touched && !policy.valid && policy.error && (
                <p role="status" className="font-semibold text-rose-500 pt-0.5">
                  {policy.error}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-accent text-onaccent text-xs font-bold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Updating password...</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>Update Password</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
