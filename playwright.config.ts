import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

// Le catalogue démarre vide : l'administrateur de test crée les références
// dont les parcours ont besoin (tests/security/fixtures.ts).
process.env.PB_E2E_ADMIN_EMAIL ??= "e2e-admin@example.test";
process.env.PB_E2E_ADMIN_PASSWORD ??= randomBytes(24).toString("hex");
const E2E_ADMIN = { email: process.env.PB_E2E_ADMIN_EMAIL, password: process.env.PB_E2E_ADMIN_PASSWORD };
const testAuth = {
  AUTH_SECRET: randomBytes(32).toString("hex"), NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
  ADMIN_EMAIL: E2E_ADMIN.email, ADMIN_PASSWORD: E2E_ADMIN.password,
  // Modules gelés (#210) activés pour Nest ; Next doit avoir été construit avec la même variable.
  NEXT_PUBLIC_ENABLE_FROZEN_FEATURES: "1",
  // Scan et prix en magasin sans service tiers : le résultat ne dépend pas d'Open Food Facts ni d'Open Prices.
  OCR_BARCODE_LOOKUP: "0", OPEN_PRICES_API_URL: "http://open-prices.invalid",
};

export default defineConfig({
  testDir: "./tests/security",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: "http://localhost:3000",
    browserName: "chromium",
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
    trace: "retain-on-failure",
  },
  webServer: [
    { command: "npm run start --workspace backend", env: { ...testAuth, NODE_ENV: "production" }, url: "http://127.0.0.1:3001/api/health", timeout: 30_000 },
    { command: "npm start", env: testAuth, url: "http://localhost:3000", timeout: 30_000 },
  ],
});
