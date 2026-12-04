/**
 * Pure animation & first-mount helpers for dashboards (UI-POLISH-2).
 */

/**
 * Returns true only when browser environment supports motion and user has not
 * requested reduced motion. Defaults to false on SSR or reduced-motion setups.
 */
export function shouldAnimateMotion(env = typeof window !== "undefined" ? window : null) {
  if (!env) return false;
  if (typeof env.IntersectionObserver !== "function") return false;
  const reduced = env.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  return !reduced;
}

/**
 * First-mount count-up latch evaluator:
 * Returns true ONLY on the first non-loading finite numeric observation so
 * refetches, tab switches, or filters never replay a 0->N count-up.
 */
export function shouldRunFirstMountCountUp({ hasAnimated, loading, value }) {
  if (hasAnimated || loading) return false;
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Clamps stagger index so entrance animations stay within the 150-500ms budget.
 */
export function clampStaggerIndex(index, maxIndex = 6) {
  const num = Number(index);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(maxIndex, Math.floor(num));
}
