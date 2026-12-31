import { defineConfig } from "vite";

// Keep private operator artifacts outside the legacy development server's routes.
export default defineConfig({
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.local/**",
        "**/*.{key,csv,db}",
        "**/*.sqlite*",
      ],
    },
  },
});
