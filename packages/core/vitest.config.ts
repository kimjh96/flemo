import { resolve } from "path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      "core",
      "dom",
      "history",
      "morph",
      "navigate",
      "platform",
      "runtime",
      "screen",
      "transition",
      "utils"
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
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.{test,spec}.{ts,tsx}", "src/**/__tests__/**", "src/index.ts"]
    }
  }
});
