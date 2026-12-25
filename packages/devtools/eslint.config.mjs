import path from "node:path";

import baseConfig from "@flemo/eslint-config";
import { structureConfig } from "@flemo/eslint-config/structure";

export default [
  ...baseConfig,
  {
    rules: {
      "import/order": [
        "error",
        {
          groups: ["builtin", "external", "internal", ["parent", "sibling", "index"], "type"],
          alphabetize: { order: "asc", caseInsensitive: true },
          pathGroupsExcludedImportTypes: [],
          "newlines-between": "always-and-inside-groups"
        }
      ]
    }
  },
  ...structureConfig({
    srcDir: path.join(import.meta.dirname, "src"),
    // "." is every file directly under src/ that is not named here.
    layers: [".", "panel", "noop", "react", "reactNoop", "index"],
    ceilings: {
      "panel/index.ts": { functions: [300] },
      "recorder.ts": { file: 650, functions: [550] }
    }
  }),
  {
    // The `@flemo/devtools/react` entry. Nothing else here may import React.
    files: ["src/react.ts"],
    rules: { "no-restricted-imports": "off" }
  },
  {
    // Opt-in through `options.log`; the console is the destination.
    files: ["src/recorder.ts"],
    rules: { "no-console": ["error", { allow: ["info"] }] }
  }
];
