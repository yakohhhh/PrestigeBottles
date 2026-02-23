import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

const config: Config = {
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",
        background: "var(--background)",
        foreground: "var(--foreground)",
        // Brand palette — Prestige Wine
        wine: {
          DEFAULT: "#722F37",
          hover: "#5A1F2A",
          light: "#722F3710",
        },
        gold: {
          DEFAULT: "#B8963E",
          light: "#B8963E12",
          muted: "#A6873A",
        },
        olive: {
          DEFAULT: "#6F7D4E",
          light: "#6F7D4E15",
        },
        // Status
        "status-sell": "#B23A48",
        "status-stable": "#9CA3AF",
        "status-amber": "#D4A373",
        // Surfaces
        "surface-bg": "#FAFAF7",
        "surface-card": "#FFFFFF",
        "surface-border": "#E8E2D9",
        // Text
        charcoal: "#1C1917",
        slate: "#78716C",
        // Legacy aliases (backward compat)
        "prestige-dark-green": "#722F37",
        "prestige-brown": "#5A1F2A",
        "prestige-charcoal": "#1C1917",
        "prestige-gray": "#78716C",
        "prestige-off-white": "#FAFAF7",
        "prestige-gold": "#B8963E",
        "prestige-gold-muted": "#A6873A",
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        destructive: {
          DEFAULT: "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--accent-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'ui-sans-serif', 'system-ui'],
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
    },
  },
  plugins: [tailwindcssAnimate],
};
export default config;
