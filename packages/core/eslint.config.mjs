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
          pathGroups: [
            { pattern: "@core/*", group: "internal", position: "before" },
            { pattern: "@history/*", group: "internal", position: "before" },
            { pattern: "@navigate/*", group: "internal", position: "before" },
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
      "platform",
      "dom",
      "utils",
      "transition",
      "history",
      "navigate",
      "screen",
      "core",
      "morph",
      "runtime",
      "index"
    ],
    knownReversals: {
      "history/createHistorySync.ts": [
        "core/TaskManager",
        "navigate/selfPopGuard",
        "navigate/store"
      ],
      "history/historyDriver.ts": ["core/TaskManager"],
      "navigate/createNavigationController.ts": ["core/TaskManager"],
      "navigate/createStepController.ts": ["core/TaskManager"],
      "navigate/selfPopGuard.ts": ["core/TaskManager"],
      "transition/enteringInitialStyle.ts": ["navigate/store"],
      "transition/typing.ts": ["navigate/store"]
    },
    ceilings: {
      "core/engine/arrivalHold.ts": { functions: [203] },
      "core/engine/createSwipeController.ts": { file: 970, functions: [891] },
      "core/engine/createTransitionEngine.ts": { file: 787, functions: [722, 677] },
      "core/engine/imageDecodeOffloader.ts": { file: 536, functions: [427] },
      "morph/attachMorph.ts": { file: 1079, functions: [584] },
      "morph/morphKeyframes.ts": { file: 453, functions: [346] },
      "morph/morphReveal.ts": { file: 555 },
      "navigate/createNavigationController.ts": { functions: [283] },
      "screen/animStartAnchor.ts": { functions: [220] },
      "transition/compileTransitionStyles.ts": { file: 798, functions: [239] }
    }
  }),
  {
    // Registries a consumer fills in by declaration merging, so they ship empty.
    files: [
      "src/transition/typing.ts",
      "src/transition/decorator/typing.ts",
      "src/transition/morphTransition/typing.ts",
      "src/transition/partTransition/typing.ts"
    ],
    rules: {
      "@typescript-eslint/no-empty-object-type": ["error", { allowWithName: "^Register[A-Z]" }]
    }
  },
  {
    // A development-only notice about the consumer's own setup.
    files: ["src/core/engine/emulationNotice.ts"],
    rules: { "no-console": ["error", { allow: ["warn"] }] }
  },
  {
    files: ["src/utils/devWarn.ts"],
    rules: { "no-console": ["error", { allow: ["error"] }] }
  }
];
