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
        // === SHADCN SEMANTIC TOKENS ===
        // Base semantic tokens mapped to CSS variables from globals.css
        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",
        background: "var(--background)",
        foreground: "var(--foreground)",

        // === BRAND PALETTE ===
        // Primary brand color — deep burgundy wine red, used for primary CTAs
        wine: {
          DEFAULT: "#722F37",   // Primary wine brand color
          hover: "#5A1F2A",     // Darker shade for hover/active states
          light: "#722F3710",   // Transparent tint for backgrounds
        },
        // Accent color — warm gold for highlights, premium badges, secondary CTAs
        gold: {
          DEFAULT: "#B8963E",   // Primary gold accent
          light: "#B8963E12",   // Transparent tint for subtle backgrounds
          muted: "#A6873A",     // Slightly muted for less prominent uses
        },
        // Tertiary accent — olive for growth indicators, success states
        olive: {
          DEFAULT: "#6F7D4E",   // Primary olive accent
          light: "#6F7D4E15",   // Transparent tint for backgrounds
        },

        // === STATUS INDICATORS ===
        // Used in bottle assessment badges and market signals
        "status-sell": "#B23A48",   // Sell / negative signal
        "status-stable": "#9CA3AF", // Stable / neutral signal
        "status-amber": "#D4A373",  // Hold / caution signal

        // === SURFACE TOKENS ===
        // Page backgrounds, card fills, and border colors
        "surface-bg": "#FAFAF7",      // Main page background (warm off-white)
        "surface-card": "#FFFFFF",     // Card / elevated surface background
        "surface-border": "#E8E2D9",   // Subtle warm border color

        // === TEXT HIERARCHY ===
        charcoal: "#1C1917",  // Primary text — high contrast headings/body
        slate: "#78716C",     // Secondary text — labels, captions, muted text

        // === LEGACY ALIASES (backward compat) ===
        "prestige-dark-green": "#722F37",
        "prestige-brown": "#5A1F2A",
        "prestige-charcoal": "#1C1917",
        "prestige-gray": "#78716C",
        "prestige-off-white": "#FAFAF7",
        "prestige-gold": "#B8963E",
        "prestige-gold-muted": "#A6873A",

        // === SHADCN COMPONENT TOKENS ===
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
