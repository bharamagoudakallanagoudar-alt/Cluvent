/**
 * client/src/utils/passwordResetHelpers.js
 *
 * Pure helpers for Forgot Password & Reset Password pages:
 * - Fragment (#token=...) extraction without leaking into query/logs
 * - Password policy validation (8..72 chars matching server registration rules) & strength hints
 * - Safe login portal link resolution (?portal=club -> /club/login, else /login)
 */

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

/**
 * Extracts and validates the presence of `token` from a URL hash fragment (e.g. "#token=abc").
 */
export function extractResetTokenFromHash(hashString) {
  if (typeof hashString !== "string" || !hashString.trim()) return null;
  const cleaned = hashString.startsWith("#") ? hashString.slice(1) : hashString;
  const params = new URLSearchParams(cleaned);
  const raw = params.get("token");
  if (!raw || !raw.trim()) return null;
  return raw.trim();
}

/**
 * Evaluates password against server policy (8..72 characters) plus confirmation match and hints.
 */
export function evaluatePasswordPolicy(password, confirmPassword = "") {
  const pwd = typeof password === "string" ? password : "";
  const confirm = typeof confirmPassword === "string" ? confirmPassword : "";

  const minLengthOk = pwd.length >= PASSWORD_MIN_LENGTH;
  const maxLengthOk = pwd.length <= PASSWORD_MAX_LENGTH;
  const hasLetter = /[a-zA-Z]/.test(pwd);
  const hasDigitOrSymbol = /[^a-zA-Z\s]/.test(pwd);
  const matches = pwd.length > 0 && pwd === confirm;

  let strengthLabel = "Enter a password";
  let strengthTone = "tone-info";
  if (pwd.length > 0) {
    if (!minLengthOk || !maxLengthOk) {
      strengthLabel = !minLengthOk ? "Too short (min 8 characters)" : "Too long (max 72 characters)";
      strengthTone = "tone-danger";
    } else if (pwd.length >= 12 && hasLetter && hasDigitOrSymbol) {
      strengthLabel = "Strong password";
      strengthTone = "tone-success";
    } else if (hasLetter && hasDigitOrSymbol) {
      strengthLabel = "Good password";
      strengthTone = "tone-success";
    } else {
      strengthLabel = "Acceptable — adding numbers or symbols makes it stronger";
      strengthTone = "tone-warning";
    }
  }

  let error = null;
  if (!minLengthOk) {
    error = `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`;
  } else if (!maxLengthOk) {
    error = `Password must not exceed ${PASSWORD_MAX_LENGTH} characters.`;
  } else if (!matches) {
    error = "Passwords do not match.";
  }

  return {
    valid: minLengthOk && maxLengthOk && matches,
    minLengthOk,
    maxLengthOk,
    hasLetter,
    hasDigitOrSymbol,
    matches,
    strengthLabel,
    strengthTone,
    error,
  };
}

/**
 * Resolves a safe back-to-login route from query params (no arbitrary redirect).
 */
export function resolveForgotPortalTarget(searchString = "") {
  const params = new URLSearchParams(typeof searchString === "string" ? searchString : "");
  const portal = (params.get("portal") || "").trim().toLowerCase();
  if (portal === "club") {
    return {
      portal: "club",
      loginPath: "/club/login",
      loginLabel: "Back to Club Lead Sign In",
    };
  }
  return {
    portal: "student",
    loginPath: "/login",
    loginLabel: "Back to Student Sign In",
  };
}
