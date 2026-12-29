/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        display: ["Plus Jakarta Sans", "Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        midnight: "#0B1020",
        navy: "#10172A",
        surface: {
          DEFAULT: "#151E32",
          elevated: "#1A243C",
          muted: "#0F1629",
        },
        charcoal: {
          950: "#0B1020",
          900: "#10172A",
          800: "#151E32",
          700: "#24304A",
        },
        brand: {
          50: "#EFF6FF",
          100: "#DBEAFE",
          400: "#7AA8FF",
          500: "#4F8CFF",
          600: "#4F8CFF",
          700: "#3B76E8",
        },
        violet: {
          500: "#8B5CF6",
          600: "#7C3AED",
        },
      },
    },
  },
  plugins: [],
};
