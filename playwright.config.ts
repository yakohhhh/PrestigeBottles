import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

const testAuth = { AUTH_SECRET: randomBytes(32).toString("hex"), NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '' };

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
