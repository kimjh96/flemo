import { resolve } from "path";

import react from "@vitejs/plugin-react-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      "history",
      "navigate",
      "renderer",
      "screen",
      "stores",
      "transition",
      "utils",
      "Route",
      "Router"
    ].map((input) => ({
      find: `@${input}`,
      replacement: resolve(__dirname, `src/${input}`)
    }))
  },
  test: {
    environment: "jsdom",
    // Most of a run went to building one jsdom per file in a fresh process. A VM
    // context isolates each file just as well and starts several times faster.
    pool: "vmThreads",
    globals: true,
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    setupFiles: ["./vitest.setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.{test,spec}.{ts,tsx}",
        "src/**/__tests__/**",
        "src/index.ts",
        "src/Route/Route.tsx",
        "src/Router/Router.tsx"
      ]
    }
  }
});
