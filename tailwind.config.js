/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        dark: {
          DEFAULT: "#070B14",
          surface: "#0D1526",
          card: "rgba(13, 21, 38, 0.88)",
        },
        brass: {
          DEFAULT: "#C9A24B",
          glow: "#E8C979",
          dark: "#8E702D",
          hairline: "rgba(201, 162, 75, 0.5)",
          subtle: "rgba(201, 162, 75, 0.25)",
        },
        ivory: {
          DEFAULT: "#F1EBDD",
          muted: "#B8AE98",
          faint: "#8C836F",
        },
        oxblood: {
          DEFAULT: "#8B2A31",
          soft: "rgba(139, 42, 49, 0.4)",
        },
      },
      fontFamily: {
        display: ["var(--font-cormorant)", "Georgia", "serif"],
        body: ["var(--font-eb-garamond)", "Garamond", "serif"],
        urdu: ["var(--font-noto-urdu)", "serif"],
        sans: ["system-ui", "-apple-system", "sans-serif"],
      },
    },
  },
  plugins: [],
};
