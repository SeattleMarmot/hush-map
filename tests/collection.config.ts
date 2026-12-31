import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: ".",
  testMatch: "collection.browser.ts",
  timeout: 50000,
  workers: 1,
  use: { actionTimeout: 5000 },
});
