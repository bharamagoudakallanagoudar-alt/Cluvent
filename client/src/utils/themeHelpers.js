/**
 * client/src/utils/themeHelpers.js
 *
 * Pure theme resolution and application helpers.
 * Kept free of JSX and browser-only assumptions for node:test compatibility.
 */

export const THEME_STORAGE_KEY = "cluvent_theme";

/**
 * Resolves active theme based on:
 * 1. Saved localStorage value ("dark" | "light") via try/catch
 * 2. matchMedia("(prefers-color-scheme: dark)") ? "dark" : "light" if matchMedia exists
 * 3. Fallback: "dark" (AMOLED standard)
 */
export function resolveTheme(storageLike, matchMediaLike) {
  try {
    if (storageLike && typeof storageLike.getItem === "function") {
      const stored = storageLike.getItem(THEME_STORAGE_KEY);
      if (stored === "dark" || stored === "light") {
        return stored;
      }
    }
  } catch {
    // Storage restricted or blocked
  }

  try {
    if (typeof matchMediaLike === "function") {
      const media = matchMediaLike("(prefers-color-scheme: dark)");
      if (media && typeof media.matches === "boolean") {
        return media.matches ? "dark" : "light";
      }
    }
  } catch {
    // Media query restricted or unsupported
  }

  return "dark";
}

/**
 * Applies theme to a document-like element (setting data-theme attribute and toggling .dark class)
 */
export function applyTheme(documentLike, theme) {
  if (!documentLike) return;
  const root = documentLike.documentElement || documentLike;

  if (typeof root.setAttribute === "function") {
    root.setAttribute("data-theme", theme);
  }

  if (root.classList) {
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }
}
