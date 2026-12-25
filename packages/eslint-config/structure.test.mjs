import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { ESLint } from "eslint";

import { baseConfig } from "./index.mjs";
import {
  CEILING_STEP,
  defaultStructureConfig,
  findMisplacedComponents,
  findUnexplainedSuppressions,
  MAX_FILE_LINES,
  MAX_FUNCTION_LINES,
  publishedPackages,
  readShippedSource,
  structureConfig
} from "./structure.mjs";

const PACKAGES_DIR = path.join(import.meta.dirname, "..");
const PUBLISHED = publishedPackages(PACKAGES_DIR);

// Components that predate the folder rule. This list may only shrink.
const KNOWN_MISPLACED_COMPONENTS = {
  react: [
    "Route.tsx",
    "Router.tsx",
    "Slot.tsx",
    "history/HistoryListener.tsx",
    "renderer/Renderer.tsx",
    "screen/Layer.tsx",
    "screen/Morph.tsx",
    "screen/ParamsProvider/ParamsProvider.tsx",
    "screen/Part.tsx",
    "screen/Screen.tsx",
    "screen/ScreenDecorator.tsx",
    "screen/ScreenFreeze.tsx",
    "screen/ScreenMotion.tsx",
    "stores/RouterScopeProvider.tsx"
  ]
};

const RULES = [
  "import/no-cycle",
  "structure/layer-direction",
  "structure/size-ceiling",
  // Bans frameworks in a neutral package. A binding narrows it to React's default import.
  "no-restricted-imports"
];

const ESLINT_CLI = path.join(
  path.dirname(fileURLToPath(import.meta.resolve("eslint/package.json"))),
  "bin/eslint.js"
);

/**
 * The structure rules that lint leaves off in `packageDir`.
 *
 * Asks ESLint in its own process, as lint does: the shared config finds the
 * package by the working directory, which here is this package's.
 */
const findMissingRules = async (packageDir) => {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [ESLINT_CLI, "--print-config", "src/index.ts"],
    { cwd: packageDir }
  );
  const { rules } = JSON.parse(stdout);
  return RULES.filter((rule) => rules[rule]?.[0] !== 2);
};

describe("every published package", () => {
  it("is found by its manifest", () => {
    assert.ok(PUBLISHED.length > 0);
  });

  for (const packageDir of PUBLISHED) {
    const name = path.basename(packageDir);
    const srcDir = path.join(packageDir, "src");

    it(`${name} lints its source with the structure rules`, async () => {
      assert.deepEqual(
        await findMissingRules(packageDir),
        [],
        "start eslint.config.mjs from @flemo/eslint-config"
      );
    });

    it(`${name} gives each component its own folder and index.ts`, () => {
      assert.deepEqual(
        findMisplacedComponents(readShippedSource(srcDir)).sort(),
        KNOWN_MISPLACED_COMPONENTS[name] ?? []
      );
    });

    it(`${name} names the rule and the reason when it silences a check`, () => {
      assert.deepEqual(findUnexplainedSuppressions(readShippedSource(srcDir)), []);
    });
  }
});

describe("the rules", () => {
  const PLANTED = [...RULES, "no-restricted-syntax"];
  // The import resolver returns real paths, and macOS links its temp directory.
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "flemo-structure-")));
  after(() => rmSync(root, { recursive: true }));

  const write = (packageDir, files) => {
    for (const [file, code] of Object.entries(files)) {
      const target = path.join(packageDir, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, code);
    }
  };

  const plant = (name, files, manifest = {}) => {
    const packageDir = path.join(root, name);
    write(packageDir, {
      "package.json": JSON.stringify({ name, ...manifest }),
      "tsconfig.json": JSON.stringify({
        compilerOptions: { paths: { "@low/*": ["./src/low/*"], "@high/*": ["./src/high/*"] } }
      }),
      ...files
    });
    return packageDir;
  };

  const lint = async (packageDir, options) => {
    const eslint = new ESLint({
      cwd: packageDir,
      overrideConfigFile: true,
      overrideConfig: [
        ...baseConfig,
        {
          settings: { "import/resolver": { typescript: { project: packageDir } } },
          // Formatting long planted files took most of this suite's time.
          rules: { "prettier/prettier": "off" }
        },
        ...(options
          ? structureConfig({ srcDir: path.join(packageDir, "src"), ...options })
          : defaultStructureConfig(packageDir))
      ]
    });
    const results = await eslint.lintFiles(["src"]);
    return results.flatMap(({ filePath, messages }) =>
      messages
        // A null rule is a file that did not parse.
        .filter(({ ruleId }) => ruleId === null || PLANTED.includes(ruleId))
        .map(({ ruleId, messageId, message }) => {
          const detail = ruleId?.startsWith("structure/") ? `:${messageId}` : "";
          return `${path.basename(filePath)} ${ruleId ?? message}${detail}`;
        })
    );
  };

  const statements = (count) => "void 0;\n".repeat(count);
  const fn = (name, lines) => `export function ${name}() {\n${statements(lines - 2)}}\n`;

  it("cover a new published package that configures nothing", async () => {
    const packageDir = plant("fresh", {
      "src/long.ts": statements(MAX_FILE_LINES + 1),
      "src/framework.ts": 'import { ref } from "vue";\nvoid ref;\n',
      "src/a.ts": 'import { b } from "./b";\nexport const a = () => b;\n',
      "src/b.ts": 'import { a } from "./a";\nexport const b = () => a;\n',
      "src/low/one.ts": 'import { two } from "../high/two";\nvoid two;\n',
      "src/high/two.ts": "export const two = 2;\n"
    });

    assert.deepEqual(publishedPackages(root), [packageDir]);
    assert.deepEqual((await lint(packageDir)).sort(), [
      "a.ts import/no-cycle",
      "b.ts import/no-cycle",
      "framework.ts no-restricted-imports",
      "long.ts structure/size-ceiling:file",
      "one.ts structure/layer-direction:unplaced",
      "two.ts structure/layer-direction:unplaced"
    ]);
  });

  it("are on in a new package whose config is only the shared one", async () => {
    const sharedConfig = pathToFileURL(path.join(import.meta.dirname, "index.mjs"));
    const packageDir = plant("shared-config-only", {
      "eslint.config.mjs": `export { default } from "${sharedConfig}";\n`,
      "src/index.ts": "export const one = 1;\n"
    });

    assert.deepEqual(await findMissingRules(packageDir), []);
  });

  it("leave a private package alone", async () => {
    const packageDir = plant(
      "internal",
      { "src/long.ts": statements(MAX_FILE_LINES + 1) },
      { private: true }
    );

    assert.ok(!publishedPackages(root).includes(packageDir));
    assert.deepEqual(defaultStructureConfig(packageDir), []);
  });

  it("ban framework imports in every form, and nothing with a similar name", async () => {
    const packageDir = plant("neutral", {
      "src/types.ts": 'import type { ReactNode } from "react";\nexport type A = ReactNode;\n',
      "src/subpath.ts": 'export { m } from "motion/react";\n',
      "src/binding.ts": 'import "@flemo/react";\n',
      "src/lazy.ts": 'void import("react-dom/client");\n',
      "src/typeQuery.ts": 'export type A = import("react").ReactNode;\n',
      "src/motion.ts": "export const spring = 1;\n",
      "src/fine.ts": 'import "./motion";\nimport "react-like";\n',
      "src/__tests__/binding.test.ts": 'import "react";\n'
    });

    assert.deepEqual((await lint(packageDir)).sort(), [
      "binding.ts no-restricted-imports",
      "lazy.ts no-restricted-syntax",
      "subpath.ts no-restricted-imports",
      "typeQuery.ts no-restricted-syntax",
      "types.ts no-restricted-imports"
    ]);
  });

  it("find a cycle through path aliases, and accept a type-only one", async () => {
    const packageDir = plant("cycles", {
      "src/low/a.ts": 'import { b } from "@high/b";\nexport const a = () => b;\n',
      "src/high/b.ts": 'import { a } from "@low/a";\nexport const b = () => a;\n',
      "src/low/c.ts": 'import type { D } from "@high/d";\nexport type C = D;\n',
      "src/high/d.ts": 'import type { C } from "@low/c";\nexport type D = C | 1;\n'
    });
    const found = await lint(packageDir, {
      layers: ["low", "high"],
      knownReversals: { "low/a.ts": ["high/b"], "low/c.ts": ["high/d"] }
    });

    assert.deepEqual(found.sort(), ["a.ts import/no-cycle", "b.ts import/no-cycle"]);
  });

  it("stop a new upward import, by alias or relative path, type or value", async () => {
    const packageDir = plant("direction", {
      "src/high/top.ts": 'import "@low/plain";\nexport const top = 1;\nexport type Top = 1;\n',
      "src/low/plain.ts": "export const plain = 1;\n",
      "src/low/alias.ts": 'import "@high/top";\n',
      "src/low/relative.ts": 'import "../high/top";\n',
      "src/low/type.ts": 'import type { Top } from "@high/top";\nexport type A = Top;\n',
      "src/low/lazy.ts": 'void import("@high/top");\n',
      "src/low/known.ts": 'import "@high/top";\n',
      "src/low/stale.ts": 'import "./plain";\nimport "@scope/high";\n'
    });
    const found = await lint(packageDir, {
      layers: ["low", "high"],
      knownReversals: { "low/known.ts": ["high/top"], "low/stale.ts": ["high/top"] }
    });

    assert.deepEqual(found.sort(), [
      "alias.ts structure/layer-direction:reversed",
      "lazy.ts structure/layer-direction:reversed",
      "relative.ts structure/layer-direction:reversed",
      "stale.ts structure/layer-direction:stale",
      "type.ts structure/layer-direction:reversed"
    ]);
  });

  it("count code only, at the limits", async () => {
    const packageDir = plant("limits", {
      "src/file.ts": `// a comment\n\n/*\n * more\n */\n${statements(MAX_FILE_LINES)}`,
      "src/function.ts": fn("atLimit", MAX_FUNCTION_LINES),
      "src/overFunction.ts": fn("over", MAX_FUNCTION_LINES + 1),
      "src/__tests__/long.test.ts": statements(MAX_FILE_LINES + 1)
    });

    assert.deepEqual(await lint(packageDir), ["overFunction.ts structure/size-ceiling:function"]);
  });

  // The first multiple of the step above `limit` that leaves a lower one above it too.
  const stepAbove = (limit) => (Math.floor(limit / CEILING_STEP) + 2) * CEILING_STEP;

  it("hold a known file to its ceiling, with room inside the step", async () => {
    const file = stepAbove(MAX_FILE_LINES);
    const files = {
      "atCeiling.ts": statements(file),
      "insideStep.ts": statements(file - CEILING_STEP + 1),
      "grown.ts": statements(file + 1),
      "lowerStep.ts": statements(file - CEILING_STEP),
      "withinLimit.ts": statements(MAX_FILE_LINES)
    };
    const packageDir = plant(
      "file-ceilings",
      Object.fromEntries(Object.entries(files).map(([name, code]) => [`src/${name}`, code]))
    );
    const found = await lint(packageDir, {
      ceilings: Object.fromEntries(Object.keys(files).map((name) => [name, { file }]))
    });

    assert.deepEqual(found.sort(), [
      "grown.ts structure/size-ceiling:file",
      "lowerStep.ts structure/size-ceiling:staleFile",
      "withinLimit.ts structure/size-ceiling:staleFile"
    ]);
  });

  it("hold each function in a known file to its own ceiling", async () => {
    const small = stepAbove(MAX_FUNCTION_LINES);
    const large = small + 2 * CEILING_STEP;
    const files = {
      "atCeiling.ts": fn("a", large) + fn("b", small),
      "insideStep.ts": fn("a", large - CEILING_STEP + 1) + fn("b", small - CEILING_STEP + 1),
      "grownSecond.ts": fn("a", large - 1) + fn("b", small + 1),
      "added.ts": fn("a", large - 1) + fn("b", small - 1) + fn("c", MAX_FUNCTION_LINES + 1),
      "lowerStep.ts": fn("a", large) + fn("b", small - CEILING_STEP),
      "oneLeft.ts": fn("a", large)
    };
    const packageDir = plant(
      "function-ceilings",
      Object.fromEntries(Object.entries(files).map(([name, code]) => [`src/${name}`, code]))
    );
    const found = await lint(packageDir, {
      ceilings: Object.fromEntries(
        Object.keys(files).map((name) => [name, { functions: [large, small] }])
      )
    });

    assert.deepEqual(
      // These files are over the file limit too, which is not what is tested here.
      found.filter((line) => /[fF]unction$/.test(line)).sort(),
      [
        "added.ts structure/size-ceiling:function",
        "grownSecond.ts structure/size-ceiling:function",
        "lowerStep.ts structure/size-ceiling:staleFunction",
        "oneLeft.ts structure/size-ceiling:staleFunction"
      ]
    );
  });

  it("refuse an exception for a file that is gone", () => {
    assert.throws(
      () => structureConfig({ srcDir: root, ceilings: { "gone.ts": { file: 500 } } }),
      /missing file: gone\.ts/
    );
  });

  it("find a component outside its own folder", () => {
    const sources = Object.fromEntries(
      ["Bare.tsx", "Card/Card.tsx", "Card/index.ts", "Card/Extra.tsx", "NoIndex/NoIndex.tsx"].map(
        (file) => [file, ""]
      )
    );
    assert.deepEqual(findMisplacedComponents(sources), [
      "Bare.tsx",
      "Card/Extra.tsx",
      "NoIndex/NoIndex.tsx"
    ]);
  });

  it("want a rule and a reason on every suppression", () => {
    const explained = [
      "// eslint-disable-next-line no-console -- the console is the destination",
      "/* eslint-disable no-console, import/order -- generated */",
      "// @ts-expect-error the DOM types lack this",
      "// eslint-disabled is a word"
    ];
    const unexplained = [
      "// eslint-disable-next-line",
      "/* eslint-disable */",
      "// eslint-disable-line no-console",
      "// eslint-disable-next-line -- no rule",
      "// eslint-disable-next-line no-console --",
      "// @ts-ignore",
      "/* @ts-nocheck */"
    ];
    assert.deepEqual(findUnexplainedSuppressions({ "a.ts": explained.join("\n") }), []);
    assert.deepEqual(
      findUnexplainedSuppressions({ "a.ts": unexplained.join("\n") }).sort(),
      unexplained.map((text, index) => `a.ts:${index + 1} ${text}`)
    );
  });
});
