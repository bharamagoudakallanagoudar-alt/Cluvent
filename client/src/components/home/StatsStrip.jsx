import { useEffect, useRef, useState } from "react";
import { api } from "../../api/client.js";
import {
  STAT_KEYS,
  formatLandingStatValue,
  normalizePublicStats,
} from "../../utils/landingHelpers.js";

export default function StatsStrip() {
  const [targetStats, setTargetStats] = useState(null);
  const [displayStats, setDisplayStats] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [inView, setInView] = useState(false);
  const sectionRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadStats() {
      try {
        const res = await api.get("/public/stats", {
          skipAuth: true,
          signal: controller.signal,
        });
        const normalized = normalizePublicStats(res?.data);
        if (!normalized) {
          setHasError(true);
          return;
        }
        setTargetStats(normalized);
        setHasError(false);
      } catch (err) {
        if (err?.name === "AbortError" || controller.signal.aborted) return;
        setHasError(true);
      }
    }

    loadStats();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReduced || typeof window.IntersectionObserver === "undefined") {
      setInView(true);
      return undefined;
    }

    const node = sectionRef.current;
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
      { threshold: 0.15 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!targetStats || !inView) return undefined;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const missingIO =
      typeof window !== "undefined" && typeof window.IntersectionObserver === "undefined";

    if (prefersReduced || missingIO || typeof window?.requestAnimationFrame !== "function") {
      setDisplayStats(targetStats);
      return undefined;
    }

    let rafId = null;
    const durationMs = 650;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);

      const frameStats = {};
      for (const { key } of STAT_KEYS) {
        const val = targetStats[key];
        frameStats[key] = typeof val === "number" ? Math.round(val * eased) : null;
      }
      setDisplayStats(frameStats);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setDisplayStats(targetStats);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [targetStats, inView]);

  const badgeClassMap = {
    accent: "cv-tint-accent",
    violet: "cv-tint-violet",
    teal: "cv-tint-teal",
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Live campus statistics"
      data-testid="stats-strip"
      className="mb-14"
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {STAT_KEYS.map((item) => {
          const rawValue = hasError ? null : displayStats ? displayStats[item.key] : null;
          const formatted = formatLandingStatValue(rawValue);

          return (
            <div
              key={item.key}
              data-testid={`stat-tile-${item.key}`}
              className="cv-card rounded-2xl p-5 min-h-[112px] flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 break-words text-xs font-medium leading-tight text-muted">{item.label}</span>
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${badgeClassMap[item.accent]}`}
                  aria-hidden="true"
                />
              </div>
              <div className="text-2xl sm:text-3xl font-bold tracking-tight text-ink tabular-nums mt-2">
                {formatted}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
