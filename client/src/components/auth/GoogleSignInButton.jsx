import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";
import { useTheme } from "../../context/ThemeContext.jsx";
import { AlertCircle, Loader2 } from "lucide-react";

/**
 * GoogleSignInButton
 *
 * Renders the official Google Identity Services (GIS) Sign-In button.
 * Restricted to @bmsce.ac.in college domain.
 * If VITE_GOOGLE_CLIENT_ID is not configured, silently renders null (no broken UI).
 */
export default function GoogleSignInButton({ onSuccess, onError, disabled = false, expectedDoor = "student" }) {
  const { loginWithGoogle } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const buttonRef = useRef(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [scriptLoaded, setScriptLoaded] = useState(false);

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

    try {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response?.credential) {
            setError("Google sign-in did not return a valid credential.");
            return;
          }

          setLoading(true);
          setError(null);

          try {
            const user = await loginWithGoogle(response.credential, expectedDoor);
            if (onSuccess) {
              onSuccess(user);
            }
          } catch (err) {
            const msg = err.message || "Google sign-in failed. Please use your official BMSCE email.";
            setError(msg);
            if (onError) onError(err);
          } finally {
            setLoading(false);
          }
        },
        hd: allowedDomain,
        auto_select: false,
        cancel_on_tap_outside: true,
      });

      // Clear previous button render
      buttonRef.current.innerHTML = "";

      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: isDark ? "filled_black" : "outline",
        size: "large",
        width: 380,
        text: "continue_with",
        shape: "pill",
        logo_alignment: "left",
      });
    } catch (initErr) {
      console.error("Google Sign-In initialization error:", initErr);
    }
  }, [clientId, scriptLoaded, isDark, allowedDomain, loginWithGoogle, onSuccess, onError, expectedDoor]);

  // If Client ID is not configured, do not render anything
  if (!clientId) {
    return null;
  }

  return (
    <div className="w-full space-y-3" data-testid="google-signin-wrapper">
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
        className={`flex justify-center w-full min-h-[44px] transition-opacity ${
          disabled || loading ? "opacity-50 pointer-events-none" : "opacity-100"
        }`}
      >
        <div
          ref={buttonRef}
          data-testid="google-signin-button"
          className="w-full flex justify-center"
        />
      </div>
    </div>
  );
}
