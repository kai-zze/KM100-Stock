/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // ── Core neutrals (warm, tuned to sit with the orange family) ──
        ink: {
          DEFAULT: "#1c1917",
          muted: "#78716c",
        },
        canvas: "#fafaf9",
        surface: {
          DEFAULT: "#ffffff",
          alt: "#f5f1ec",
        },
        line: "#e7e5e4",
        // ── Platform accent (shared by KM100 + PETC) ──
        brand: {
          DEFAULT: "#f58220",
          strong: "#b45309",
          hover: "#db6a0c",
          soft: "#fdf0e3",
          ink: "#7a3a06",
        },
        // ── Dynamic brand accent — recolours with the selected company ──
        primary: {
          50: "rgb(var(--primary-50) / <alpha-value>)",
          100: "rgb(var(--primary-100) / <alpha-value>)",
          200: "rgb(var(--primary-200) / <alpha-value>)",
          300: "rgb(var(--primary-300) / <alpha-value>)",
          400: "rgb(var(--primary-400) / <alpha-value>)",
          500: "rgb(var(--primary-500) / <alpha-value>)",
          600: "rgb(var(--primary-600) / <alpha-value>)",
          700: "rgb(var(--primary-700) / <alpha-value>)",
          800: "rgb(var(--primary-800) / <alpha-value>)",
          900: "rgb(var(--primary-900) / <alpha-value>)",
          950: "rgb(var(--primary-950) / <alpha-value>)",
        },
        // ── Fixed caution palette for semantic warnings (never themed) ──
        caution: {
          50: "#fffbeb",
          100: "#fef3c7",
          200: "#fde68a",
          300: "#fcd34d",
          400: "#fbbf24",
          500: "#f59e0b",
          600: "#d97706",
          700: "#b45309",
          800: "#92400e",
          900: "#78350f",
          950: "#451a03",
        },
        // ── Per-tenant accents (loaded from facility/org settings) ──
        tenant: {
          km100: "#f58220",
          petc: "#1e3a8a",
          knoah: "#3e8b94",
          goose: "#e02b2b",
        },
        // ── Semantic status (kept separate from brand/tenant) ──
        status: {
          good: "#059669",
          fair: "#d97706",
          bad: "#e11d48",
          idle: "#78716c",
        },
      },
      fontFamily: {
        sans: [
          '"Inter"',
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
        heading: [
          '"Plus Jakarta Sans"',
          '"Inter"',
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};
