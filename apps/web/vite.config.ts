import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Build identity for the public status page. Vercel exposes these system
// variables to the build; locally they are absent and show as "local".
const buildInfo = {
  commit: process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
  branch: process.env.VERCEL_GIT_COMMIT_REF ?? "local",
  builtAt: new Date().toISOString(),
};

export default defineConfig({
  plugins: [react()],
  define: { __WEB_BUILD__: JSON.stringify(buildInfo) },
  server: { port: 5173 },
  build: { outDir: "dist", sourcemap: true },
});
