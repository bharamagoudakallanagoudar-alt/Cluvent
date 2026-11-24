import { createContext, useContext, useState, useEffect } from "react";
import { resolveTheme, applyTheme, THEME_STORAGE_KEY } from "../utils/themeHelpers.js";

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const storage = typeof window !== "undefined" ? window.localStorage : null;
    const matchMedia = typeof window !== "undefined" ? window.matchMedia?.bind(window) : null;
    return resolveTheme(storage, matchMedia);
  });

  useEffect(() => {
    if (typeof document !== "undefined") {
      applyTheme(document, theme);
    }

    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      }
    } catch {
      // ignore storage error
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, isDark: theme === "dark" }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
