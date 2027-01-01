import { defineConfig } from "@playwright/test";
import offline from "./library.config";

export default defineConfig({
  ...offline,
  testMatch: "campus.offline.ts",
  workers: 2,
  timeout: 55000,
  outputDir: ".local/campus-results",
});
