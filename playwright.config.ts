import { defineConfig } from "@playwright/test";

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
    { command: "npm run start --workspace backend", env: { NODE_ENV: "production" }, url: "http://127.0.0.1:3001/api/health", timeout: 30_000 },
    { command: "npm start", url: "http://localhost:3000", timeout: 30_000 },
  ],
});
