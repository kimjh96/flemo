import path from "node:path";

import reactConfig from "@flemo/eslint-config/react";
import { structureConfig } from "@flemo/eslint-config/structure";

export default [
  ...reactConfig,
  {
    rules: {
      "import/order": [
        "error",
        {
          groups: ["builtin", "external", "internal", ["parent", "sibling", "index"], "type"],
          pathGroups: [
            { pattern: "react*", group: "builtin", position: "before" },
            { pattern: "@flemo/core", group: "external", position: "after" },
            { pattern: "@history/*", group: "internal", position: "before" },
            { pattern: "@navigate/*", group: "internal", position: "before" },
            { pattern: "@renderer/*", group: "internal", position: "before" },
            { pattern: "@screen/*", group: "internal", position: "before" },
            { pattern: "@transition/*", group: "internal", position: "before" },
            { pattern: "@utils/*", group: "internal", position: "before" }
          ],
          alphabetize: { order: "asc", caseInsensitive: true },
          pathGroupsExcludedImportTypes: [],
          "newlines-between": "always-and-inside-groups"
        }
      ]
    }
  },
  ...structureConfig({
    srcDir: path.join(import.meta.dirname, "src"),
    layers: [
      "RouterScopeContext",
      "RouterIdContext",
      "RouterDepthContext",
      "RouterTarget",
      "Route",
      "utils",
      "stores",
      "screen",
      "navigate",
      "renderer",
      "history",
      "transition",
      "Slot",
      "Router",
      "index"
    ],
    knownReversals: {
      "stores/RouterScopeProvider/RouterScopeProvider.tsx": ["screen/store"],
      "stores/useScreenStore.ts": ["screen/store"]
    },
    ceilings: {
      "screen/ScreenMotion/ScreenMotion.tsx": { file: 700, functions: [650] }
    }
  }),
  {
    // Registries a consumer fills in by declaration merging, so they ship empty.
    files: ["src/Route/Route.tsx", "src/RouterTarget.ts"],
    rules: {
      "@typescript-eslint/no-empty-object-type": ["error", { allowWithName: "^Register[A-Z]" }]
    }
  },
  {
    // Reports a consumer's own mistake, in development only.
    files: ["src/utils/devDiagnostics.ts"],
    rules: { "no-console": ["error", { allow: ["error"] }] }
  }
];
