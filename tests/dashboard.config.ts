import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: ".",
  testMatch: "dashboard.browser.ts",
  workers: 1,
  timeout: 45000,
  outputDir: ".local/dashboard-results",
  use: {
    channel: "chrome",
    actionTimeout: 4100,
    reducedMotion: "reduce",
    screenshot: "only-on-failure",
  },
});
