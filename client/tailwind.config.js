/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Sora", "system-ui", "-apple-system", "sans-serif"],
      },
      fontSize: {
        display: ["3.5rem", { lineHeight: "3.75rem", letterSpacing: "-0.025em" }], // 56/60
        h2: ["2.25rem", { lineHeight: "2.625rem", letterSpacing: "-0.02em" }],    // 36/42
        h3: ["1.375rem", { lineHeight: "1.75rem", letterSpacing: "-0.01em" }],     // 22/28
        body: ["1rem", { lineHeight: "1.625rem" }],                                // 16/26
        small: ["0.8125rem", { lineHeight: "1.125rem" }],                          // 13/18
        eyebrow: ["0.75rem", { lineHeight: "1rem", letterSpacing: "0.08em" }],     // 12/16 tracking 0.08em
      },
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        panel: "var(--panel)",
        faint: "var(--faint)",
        onaccent: "var(--onaccent)",
        card: "var(--card-bg)",
        raised: "var(--raised-bg)",
        ink: "var(--ink)",
        accent: "var(--accent)",
        muted: "var(--muted)",
        line: "var(--line)",
        "tint-violet": "var(--tint-violet)",
        "tint-teal": "var(--tint-teal)",
      },
      backgroundColor: {
        glass: "var(--glass-bg)",
        card: "var(--card-bg)",
        raised: "var(--raised-bg)",
      },
      borderColor: {
        glass: "var(--glass-border)",
        card: "var(--card-border)",
        line: "var(--line)",
      },
    },
  },
  plugins: [],
};
