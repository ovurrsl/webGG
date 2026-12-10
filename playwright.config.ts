import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4174",
    channel: "chrome",
    headless: true,
    trace: "off",
  },
  webServer: {
    command: "pnpm --filter @webgg/web preview",
    url: "http://localhost:4174",
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
