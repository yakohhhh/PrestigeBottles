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
        // Brand palette
        wine: {
          DEFAULT: "#7A1E2C",
          hover: "#5E1622",
          light: "#7A1E2C10",
        },
        gold: {
          DEFAULT: "#C9A86A",
          light: "#C9A86A15",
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
        "surface-bg": "#F7F6F4",
        "surface-card": "#ECE9E6",
        "surface-border": "#E0DDD9",
        // Text
        charcoal: "#2B2B2B",
        slate: "#6B7280",
        // Legacy aliases (backward compat)
        "prestige-dark-green": "#7A1E2C",
        "prestige-brown": "#5E1622",
        "prestige-charcoal": "#2B2B2B",
        "prestige-gray": "#6B7280",
        "prestige-off-white": "#F7F6F4",
        "prestige-gold": "#C9A86A",
        "prestige-gold-muted": "#B89A5A",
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
