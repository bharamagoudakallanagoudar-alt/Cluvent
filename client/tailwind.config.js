/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Sora", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        bg: "var(--bg)",
        ink: "var(--ink)",
        accent: "var(--accent)",
        muted: "var(--muted)",
        line: "var(--line)",
      },
      backgroundColor: {
        glass: "var(--glass-bg)",
      },
      borderColor: {
        glass: "var(--glass-border)",
      },
    },
  },
  plugins: [],
};
