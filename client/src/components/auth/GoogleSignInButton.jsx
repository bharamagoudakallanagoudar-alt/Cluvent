import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";
import { useTheme } from "../../context/ThemeContext.jsx";
import { AlertCircle, Loader2 } from "lucide-react";
import PolicyConsentCheckbox from "../legal/PolicyConsentCheckbox.jsx";

/**
 * GoogleSignInButton
 *
 * Renders the official Google Identity Services (GIS) Sign-In button.
 * Restricted to @bmsce.ac.in college domain.
 * If VITE_GOOGLE_CLIENT_ID is missing, show a setup hint instead of an empty slot.
 */
export default function GoogleSignInButton({ onSuccess, onError, disabled = false, expectedDoor = "student", consentAccepted = false }) {
  const { loginWithGoogle } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const buttonRef = useRef(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [consentRequired, setConsentRequired] = useState(false);
  const [googleCredential, setGoogleCredential] = useState(null);
  const [googleConsentAccepted, setGoogleConsentAccepted] = useState(false);

  const finishGoogleSignIn = useCallback(async (credential, accepted) => {
    setLoading(true);
    setError(null);
    try {
      const user = await loginWithGoogle(credential, expectedDoor, accepted);
      setConsentRequired(false);
      setGoogleCredential(null);
      if (onSuccess) onSuccess(user);
    } catch (err) {
      if (err.data?.code === "CONSENT_REQUIRED") {
        setGoogleCredential(credential);
        setGoogleConsentAccepted(false);
        setConsentRequired(true);
        setError(null);
        return;
      }
      const msg = err.message || "Google sign-in failed. Please use your official BMSCE email.";
      setError(msg);
      if (onError) onError(err);
    } finally {
      setLoading(false);
    }
  }, [loginWithGoogle, expectedDoor, onSuccess, onError]);

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const allowedDomain = import.meta.env.VITE_ALLOWED_EMAIL_DOMAIN || "bmsce.ac.in";

  // Load Google Identity Services script once
  useEffect(() => {
    if (!clientId) return;

    if (window.google?.accounts?.id) {
      setScriptLoaded(true);
      return;
    }

    const existingScript = document.getElementById("google-gsi-client");
    if (existingScript) {
      existingScript.addEventListener("load", () => setScriptLoaded(true));
      return;
    }

    const script = document.createElement("script");
    script.id = "google-gsi-client";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => setScriptLoaded(true);
    script.onerror = () => {
      setError("Failed to load Google Sign-In SDK. Please try again.");
    };
    document.head.appendChild(script);
  }, [clientId]);

  // Initialize and render Google button
  useEffect(() => {
    if (!clientId || !scriptLoaded || !buttonRef.current || !window.google?.accounts?.id) {
      return;
    }

    let renderedWidth = null;
    try {
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response) => {
        if (!response?.credential) {
          setError("Google sign-in did not return a valid credential.");
          return;
        }

        void finishGoogleSignIn(response.credential, consentAccepted);
      },
      hd: allowedDomain,
      auto_select: false,
      cancel_on_tap_outside: true,
    });

    const renderGoogleButton = () => {
      const availableWidth = Math.floor(buttonRef.current?.getBoundingClientRect().width || 380);
      const buttonWidth = Math.max(120, Math.min(380, availableWidth));
      if (buttonWidth === renderedWidth) return;

      renderedWidth = buttonWidth;
      buttonRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: isDark ? "filled_black" : "outline",
        size: "large",
        width: buttonWidth,
        text: "continue_with",
        shape: "pill",
        logo_alignment: "left",
      });
    };

      renderGoogleButton();
      const resizeObserver = new ResizeObserver(renderGoogleButton);
      resizeObserver.observe(buttonRef.current);
      return () => resizeObserver.disconnect();
    } catch (initErr) {
      console.error("Google Sign-In initialization error:", initErr);
      setError("Google sign-in could not start. Check the OAuth client ID and this site's authorized origin.");
    }
  }, [clientId, scriptLoaded, isDark, allowedDomain, finishGoogleSignIn, consentAccepted]);

  // Explain why the Google control is unavailable instead of leaving a blank slot.
  if (!clientId) {
    return (
      <div
        role="status"
        data-testid="google-signin-unconfigured"
        className="google-signin-unconfigured flex items-start gap-2 rounded-2xl p-3 text-xs leading-relaxed"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        Google sign-in isn’t configured for this build. Use your college email and password.
      </div>
    );
  }

  return (
    <div className="w-full space-y-3" data-testid="google-signin-wrapper">
      {consentRequired && googleCredential && (
        <div className="space-y-3 rounded-2xl border border-line bg-glass p-3" data-testid="google-consent-prompt">
          <p className="text-xs text-ink">Consent is required before creating a new account.</p>
          <PolicyConsentCheckbox checked={googleConsentAccepted} onChange={setGoogleConsentAccepted} />
          <button type="button" disabled={!googleConsentAccepted || loading} onClick={() => void finishGoogleSignIn(googleCredential, true)} className="w-full rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent">
            {loading ? "Continuing…" : "Continue with consent"}
          </button>
        </div>
      )}
      {error && (
        <div
          data-testid="google-error-banner"
          className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2.5 animate-fadeIn"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="leading-relaxed">{error}</div>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-2 text-xs text-muted gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-accent" />
          <span>Verifying with Google...</span>
        </div>
      )}

      <div
        className={`flex justify-center w-full min-w-0 min-h-[44px] transition-opacity ${
          disabled || loading ? "opacity-50 pointer-events-none" : "opacity-100"
        }`}
      >
        <div
          ref={buttonRef}
          data-testid="google-signin-button"
          className="w-full max-w-full min-w-0 flex justify-center overflow-hidden"
        />
      </div>
    </div>
  );
}
