import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Build used only by the Playwright golden-path suite (e2e/). Auth0 is
// replaced by e2e/auth0-stub.tsx and the API base points at a host the
// specs intercept, so no real tenant or API is touched.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@auth0/auth0-react": fileURLToPath(
        new URL("./e2e/auth0-stub.tsx", import.meta.url),
      ),
    },
  },
  define: {
    __WEB_BUILD__: JSON.stringify({ commit: "e2e", branch: "e2e", builtAt: "2026-12-21T00:00:00.000Z" }),
    "import.meta.env.VITE_API_BASE_URL": JSON.stringify("https://api.e2e.test"),
  },
  build: { outDir: "dist-e2e" },
  preview: { port: 4174, strictPort: true },
});
