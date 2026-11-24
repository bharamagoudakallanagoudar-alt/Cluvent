import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveTheme, applyTheme, THEME_STORAGE_KEY } from "./themeHelpers.js";

describe("themeHelpers - resolveTheme", () => {
  it("uses saved localStorage value if 'light'", () => {
    const mockStorage = {
      getItem: (key) => (key === THEME_STORAGE_KEY ? "light" : null),
    };
    const theme = resolveTheme(mockStorage, () => ({ matches: true }));
    assert.equal(theme, "light");
  });

  it("uses saved localStorage value if 'dark'", () => {
    const mockStorage = {
      getItem: (key) => (key === THEME_STORAGE_KEY ? "dark" : null),
    };
    const theme = resolveTheme(mockStorage, () => ({ matches: false }));
    assert.equal(theme, "dark");
  });

  it("falls back to matchMedia dark if storage is empty", () => {
    const mockStorage = { getItem: () => null };
    const mockMatchMedia = (query) => ({
      matches: query.includes("dark"),
    });
    const theme = resolveTheme(mockStorage, mockMatchMedia);
    assert.equal(theme, "dark");
  });

  it("falls back to matchMedia light if storage is empty and OS prefers light", () => {
    const mockStorage = { getItem: () => null };
    const mockMatchMedia = (query) => ({
      matches: !query.includes("dark"),
    });
    const theme = resolveTheme(mockStorage, mockMatchMedia);
    assert.equal(theme, "light");
  });

  it("falls back to 'dark' if storage throws and matchMedia is missing", () => {
    const brokenStorage = {
      getItem: () => {
        throw new Error("SecurityError: Access denied");
      },
    };
    const theme = resolveTheme(brokenStorage, null);
    assert.equal(theme, "dark");
  });

  it("navigation persistence: simulated route transitions preserve stored light theme", () => {
    const persistentStore = new Map([[THEME_STORAGE_KEY, "light"]]);
    const mockStorage = {
      getItem: (k) => persistentStore.get(k) || null,
      setItem: (k, v) => persistentStore.set(k, v),
    };

    // Step 1: User on /student
    const dashboardTheme = resolveTheme(mockStorage, null);
    assert.equal(dashboardTheme, "light");

    // Step 2: User navigates to /student/calendar/2026-11-20
    const dayPageTheme = resolveTheme(mockStorage, null);
    assert.equal(dayPageTheme, "light");

    // Step 3: User navigates back to /student
    const backTheme = resolveTheme(mockStorage, null);
    assert.equal(backTheme, "light");
  });
});

describe("themeHelpers - applyTheme", () => {
  it("applies data-theme attribute and adds 'dark' class for dark theme", () => {
    const attributes = {};
    const classes = new Set();
    const documentLike = {
      documentElement: {
        setAttribute: (k, v) => {
          attributes[k] = v;
        },
        classList: {
          add: (c) => classes.add(c),
          remove: (c) => classes.delete(c),
        },
      },
    };

    applyTheme(documentLike, "dark");
    assert.equal(attributes["data-theme"], "dark");
    assert.ok(classes.has("dark"));
  });

  it("applies data-theme attribute and removes 'dark' class for light theme", () => {
    const attributes = {};
    const classes = new Set(["dark"]);
    const documentLike = {
      documentElement: {
        setAttribute: (k, v) => {
          attributes[k] = v;
        },
        classList: {
          add: (c) => classes.add(c),
          remove: (c) => classes.delete(c),
        },
      },
    };

    applyTheme(documentLike, "light");
    assert.equal(attributes["data-theme"], "light");
    assert.ok(!classes.has("dark"));
  });
});
