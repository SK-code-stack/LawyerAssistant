/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        midnight: {
          DEFAULT: "#0A1020",
          deep: "#050811",
        },
        surface: {
          DEFAULT: "#111A2E",
          card: "#111A2E",
          elevated: "#16223A",
          floating: "#1C2945",
        },
        brass: {
          DEFAULT: "#C8A24A",
          light: "#DFBE6E",
          dark: "#9E7B2F",
          muted: "rgba(200, 162, 74, 0.15)",
        },
        emerald: {
          DEFAULT: "#3FB68B",
          dark: "#2A7C5E",
          muted: "rgba(63, 182, 139, 0.15)",
        },
        amber: {
          DEFAULT: "#E0A93B",
          muted: "rgba(224, 169, 59, 0.15)",
        },
        ivory: {
          DEFAULT: "#F3EEE3",
          muted: "#9AA4B8",
          faint: "#647087",
        },
        teal: {
          DEFAULT: "#5FD0C4",
          muted: "rgba(95, 208, 196, 0.15)",
        },
        cyan: {
          DEFAULT: "#4DE3FF",
          electric: "#4DE3FF",
          muted: "rgba(77, 227, 255, 0.15)",
        },
        iceBlue: {
          DEFAULT: "#7FB5FF",
          muted: "rgba(127, 181, 255, 0.15)",
        },
        violet: {
          DEFAULT: "#8B7CFF",
          soft: "#8B7CFF",
          muted: "rgba(139, 124, 255, 0.15)",
        },
      },
      fontFamily: {
        serif: ["'Cormorant Garamond'", "Georgia", "serif"],
        sans: ["'Inter'", "system-ui", "-apple-system", "sans-serif"],
      },
      boxShadow: {
        goldGlow: "0 0 25px rgba(200, 162, 74, 0.25)",
        goldGlowLg: "0 0 45px rgba(200, 162, 74, 0.35)",
        cardDark: "0 10px 30px -10px rgba(0, 0, 0, 0.5)",
      },
    },
  },
  plugins: [],
};
