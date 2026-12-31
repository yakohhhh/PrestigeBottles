import { defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"
import path from "path"

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    // Unit tests never contact the configured cloud project.
    env: { NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '' },
    setupFiles: "./vitest.setup.ts",
    include: [
      "__tests__/**/*.{test,spec}.{ts,tsx}",
      "backend/src/**/*.{test,spec}.ts",
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      reportsDirectory: "./coverage",
      // Seuil initial (#212), environ 2 points sous le relevé du 2026-12-31 (docs/testing.md) :
      // il empêche une baisse. À relever quand la couverture progresse, jamais à baisser pour faire passer une PR.
      thresholds: { statements: 76, branches: 69, functions: 73, lines: 77 },
      include: [
        "app/**/*.{ts,tsx}",
        "components/**/*.{ts,tsx}",
        "context/**/*.{ts,tsx}",
        "hooks/**/*.{ts,tsx}",
        "lib/**/*.{ts,tsx}",
        "backend/src/**/*.ts",
      ],
      exclude: [
        "**/*.d.ts",
        "**/*.spec.ts",
        "**/*.test.ts",
        "backend/src/main.ts",
        "app/design-system/**",
      ],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
})
