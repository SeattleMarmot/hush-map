import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: ".",
  testMatch: "library.offline.ts",
  timeout: 18000,
  use: {
    channel: "chrome",
    offline: true,
    locale: "en-US",
    actionTimeout: 3500,
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1366, height: 860 } } },
    {
      name: "phone",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "compact",
      use: {
        viewport: { width: 320, height: 680 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
