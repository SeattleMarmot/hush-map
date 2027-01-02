import { defineConfig } from "@playwright/test";
const baseURL = process.env.HUSH_URL ?? "http://127.0.0.1:4173/";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  timeout: 25000,
  workers: 2,
  use: {
    baseURL,
    channel: "chrome",
    actionTimeout: 4500,
    locale: "en-US",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: process.env.HUSH_URL
    ? undefined
    : {
        command: "npm run preview -- --outDir .local/legacy-build --port 4173 --strictPort",
        url: baseURL,
        reuseExistingServer: false,
      },
});
