import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Sparkles } from "lucide-react";
import {
  shouldAnimateMotion,
  shouldRunFirstMountCountUp,
} from "../../utils/dashboardMotion.js";

/**
 * Animates a KPI number on first mount only (refetches/filter changes never reset to 0).
 * Shows the final value immediately under prefers-reduced-motion or when IntersectionObserver is missing.
 */
export function CountUpValue({ value, loading = false, fallback = "--", className = "" }) {
  const isFiniteNum = typeof value === "number" && Number.isFinite(value);
  const [displayed, setDisplayed] = useState(() => (isFiniteNum ? value : null));
  const [inView, setInView] = useState(false);
  const hasAnimatedRef = useRef(false);
  const spanRef = useRef(null);

  useEffect(() => {
    if (!shouldAnimateMotion()) {
      setInView(true);
      return undefined;
    }

    const node = spanRef.current;
    if (!node) {
      setInView(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isFiniteNum) {
      setDisplayed(null);
      return undefined;
    }

    if (
      !shouldRunFirstMountCountUp({
        hasAnimated: hasAnimatedRef.current,
        loading,
        value,
      })
    ) {
      setDisplayed(value);
      return undefined;
    }

    if (!inView) {
      return undefined;
    }

    if (!shouldAnimateMotion() || typeof window?.requestAnimationFrame !== "function" || value === 0) {
      hasAnimatedRef.current = true;
      setDisplayed(value);
      return undefined;
    }

    hasAnimatedRef.current = true;
    let rafId = null;
    const durationMs = 400;
    const start = performance.now();

    const step = (now) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(value * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setDisplayed(value);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [value, loading, inView, isFiniteNum]);

  if (loading) {
    return null;
  }

  return (
    <span ref={spanRef} className={className}>
      {isFiniteNum ? (displayed ?? value) : fallback}
    </span>
  );
}

/**
 * Non-focus-stealing polite live celebration banner + CSS-only confetti burst.
 * Completely skips confetti bursts under prefers-reduced-motion: reduce.
 */
export function SuccessCelebration({ celebration }) {
  const animate = shouldAnimateMotion();

  if (!celebration) {
    return <div aria-live="polite" className="sr-only" />;
  }

  return (
    <>
      <div aria-live="polite" className="sr-only">
        {celebration.title}. {celebration.subtitle || ""}
      </div>

      {animate && (
        <div
          data-testid="success-celebration"
          className="fixed bottom-5 right-5 z-50 pointer-events-none max-w-sm"
          aria-hidden="true"
        >
          <div className="cv-card rounded-2xl px-4 py-3 shadow-lg flex items-center gap-3 relative overflow-visible cv-celebration-toast">
            <span className="cv-confetti-burst" aria-hidden="true">
              <i className="cv-confetti-dot cv-c1" />
              <i className="cv-confetti-dot cv-c2" />
              <i className="cv-confetti-dot cv-c3" />
              <i className="cv-confetti-dot cv-c4" />
              <i className="cv-confetti-dot cv-c5" />
            </span>
            <div className="w-8 h-8 rounded-xl cv-badge-success flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 cv-badge-pop-once" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-ink flex items-center gap-1">
                <span>{celebration.title}</span>
                <Sparkles className="w-3 h-3 text-accent shrink-0" />
              </div>
              {celebration.subtitle && (
                <div className="text-[11px] text-muted truncate">{celebration.subtitle}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Small crisp geometric outline SVG illustration for dashboard empty states.
 */
export function DashboardEmptyIllustration({ variant = "default" }) {
  return (
    <svg
      viewBox="0 0 80 56"
      className="w-16 h-12 mx-auto mb-2.5"
      aria-hidden="true"
    >
      <rect
        x="8"
        y="10"
        width="64"
        height="40"
        rx="10"
        fill="var(--panel)"
        stroke="var(--line)"
        strokeWidth="1.5"
      />
      <rect
        x="16"
        y="18"
        width="26"
        height="5"
        rx="2.5"
        fill="var(--accent)"
        opacity="0.35"
      />
      <rect
        x="16"
        y="27"
        width="44"
        height="4"
        rx="2"
        fill="var(--muted)"
        opacity="0.25"
      />
      <rect
        x="16"
        y="35"
        width="32"
        height="4"
        rx="2"
        fill="var(--muted)"
        opacity="0.2"
      />
      {variant === "registrations" ? (
        <circle cx="58" cy="20" r="5" fill="var(--tint-teal)" opacity="0.55" />
      ) : (
        <circle cx="58" cy="20" r="5" fill="var(--tint-violet)" opacity="0.55" />
      )}
    </svg>
  );
}
