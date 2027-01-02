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
        "**/release/Campus*",
        "**/release/Hush-Campus*",
        "**/release/Site-Check*",
        "**/release/*SVG/**",
        "**/release/*.md",
        "**/*.{key,csv,db}",
        "**/*.sqlite*",
      ],
    },
  },
});
