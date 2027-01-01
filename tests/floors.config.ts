import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: ".",
  testMatch: "floors.browser.ts",
  workers: 1,
  timeout: 75000,
  use: {
    channel: "chrome",
    offline: true,
    reducedMotion: "reduce",
    actionTimeout: 3500,
  },
});
