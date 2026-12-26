import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

// The checks behind docs/instructions/code-structure.md.
//
// They apply to every PUBLISHED package under `packages/`, found by reading its
// package.json, so a new one is covered without being named here. A package adds
// its own folder order, and what already broke a rule when the rule was written,
// by spreading `structureConfig` in its own eslint.config.mjs.

// The limits, in lines of code: comments and blank lines are not counted. This is
// the only place they are written. After changing one, run lint: it lists every
// ceiling that has to be added or removed.
//
// Chosen by the maintainer against the source as of 2026-12. Of 202 shipped files,
// 9 were over 400. 13 functions were over 200; a limit of 100 would have caught 30,
// mostly factories and components whose count includes every function inside them.
export const MAX_FILE_LINES = 400;
export const MAX_FUNCTION_LINES = 200;

const toPosix = (file) => file.split(path.sep).join("/");
const inSource = (srcDir, file) => toPosix(path.relative(srcDir, file));

// Ceilings move in steps this wide, so an ordinary fix to code already over a
// limit fits without squeezing lines out elsewhere. 50 is the maintainers' choice.
export const CEILING_STEP = 50;

/** The ceiling for code of this size, or 0 when it is within the limit. */
const ceilingFor = (lines, max) =>
  lines > max ? Math.ceil(lines / CEILING_STEP) * CEILING_STEP : 0;

/** How many lines between the first and last token of `node` hold code. */
const countCodeLines = (sourceCode, node) => {
  const lines = new Set();
  for (const token of sourceCode.getTokens(node)) {
    for (let line = token.loc.start.line; line <= token.loc.end.line; line += 1) {
      if (sourceCode.lines[line - 1].trim() !== "") lines.add(line);
    }
  }
  return lines.size;
};

// A ceiling is the current size rounded up to the next CEILING_STEP. Passing it
// fails. So does shrinking into a lower step without lowering the ceiling, because
// the slack would let the file grow back.
//
// Functions over the limit are matched to their ceilings by size, largest
// first. ESLint's own `max-lines-per-function` takes one number per file, which
// would let every smaller function in that file grow up to the largest one.
const sizeCeiling = {
  meta: {
    type: "suggestion",
    schema: [
      {
        type: "object",
        properties: {
          file: { type: "integer" },
          functions: { type: "array", items: { type: "integer" } }
        },
        additionalProperties: false
      }
    ],
    messages: {
      file: "File has {{actual}} lines of code; its limit is {{limit}}. Split it by responsibility.",
      function:
        "Function has {{actual}} lines of code; its limit is {{limit}}. Split it by responsibility.",
      staleFile:
        "File is down to {{actual}} lines of code. In eslint.config.mjs, lower its ceiling from {{limit}} to {{fits}} (0 means remove it).",
      staleFunction:
        "The functions over {{max}} lines are now [{{actual}}]. In eslint.config.mjs, lower their ceilings from [{{limit}}] to [{{fits}}]."
    }
  },
  create(context) {
    const { sourceCode } = context;
    const { file: fileCeiling, functions: ceilings = [] } = context.options[0] ?? {};
    const oversized = [];

    const measure = (node) => {
      const lines = countCodeLines(sourceCode, node);
      if (lines > MAX_FUNCTION_LINES) oversized.push({ node, lines });
    };

    return {
      FunctionDeclaration: measure,
      FunctionExpression: measure,
      ArrowFunctionExpression: measure,
      "Program:exit"(program) {
        const actual = countCodeLines(sourceCode, program);
        const limit = fileCeiling ?? MAX_FILE_LINES;
        if (actual > limit) {
          context.report({ node: program, messageId: "file", data: { actual, limit } });
        } else if (fileCeiling > ceilingFor(actual, MAX_FILE_LINES)) {
          context.report({
            node: program,
            messageId: "staleFile",
            data: { actual, limit, fits: ceilingFor(actual, MAX_FILE_LINES) }
          });
        }

        oversized.sort((a, b) => b.lines - a.lines);
        const allowed = [...ceilings].sort((a, b) => b - a);
        const grown = oversized.filter(
          ({ lines }, index) => lines > (allowed[index] ?? MAX_FUNCTION_LINES)
        );
        for (const { node, lines } of grown) {
          context.report({
            node,
            messageId: "function",
            data: {
              actual: lines,
              limit: allowed[oversized.findIndex((f) => f.node === node)] ?? MAX_FUNCTION_LINES
            }
          });
        }
        const fits = oversized.map(({ lines }) => ceilingFor(lines, MAX_FUNCTION_LINES));
        if (grown.length === 0 && allowed.some((ceiling, index) => ceiling > (fits[index] ?? 0))) {
          context.report({
            node: program,
            messageId: "staleFunction",
            data: {
              actual: oversized.map(({ lines }) => lines).join(", "),
              limit: allowed.join(", "),
              fits: fits.join(", "),
              max: MAX_FUNCTION_LINES
            }
          });
        }
      }
    };
  }
};

// `layers` lists a package's folders from the bottom up. A file may import its
// own layer and anything below it. Files directly under `src/` are layers of
// their own by name, or share the "." layer where a package declares one.
const layerDirection = {
  meta: {
    type: "problem",
    schema: [
      {
        type: "object",
        properties: {
          srcDir: { type: "string" },
          layers: { type: "array", items: { type: "string" } },
          knownReversals: { type: "array", items: { type: "string" } }
        },
        required: ["srcDir", "layers"],
        additionalProperties: false
      }
    ],
    messages: {
      reversed:
        '"{{from}}" sits below "{{to}}" and may not import it. Move the shared code down instead.',
      unplaced: 'Give "{{layer}}" a place in the layer order in eslint.config.mjs.',
      stale: 'This file no longer imports "{{to}}". Remove it from the known reversals.'
    }
  },
  create(context) {
    const { srcDir, layers, knownReversals = [] } = context.options[0];
    const file = inSource(srcDir, context.filename);
    const unused = new Set(knownReversals);

    // `inside` is a path relative to src: "core/engine/x.ts", "Route", "stores".
    const layerOf = (inside) => {
      const [head, ...rest] = inside.split("/");
      const name = rest.length > 0 ? head : head.replace(/\.tsx?$/, "");
      if (layers.includes(name)) return name;
      const isRootFile =
        rest.length === 0 &&
        [".ts", ".tsx"].some((ext) => existsSync(path.join(srcDir, name + ext)));
      return isRootFile && layers.includes(".") ? "." : name;
    };

    const insideSource = (specifier) => {
      if (specifier.startsWith(".")) {
        const target = path.resolve(path.dirname(context.filename), specifier);
        return inSource(srcDir, target);
      }
      // The aliases are `@<folder>` and `@<root file>`; a scoped package is not
      // one of ours unless `src/` holds that name.
      if (!specifier.startsWith("@")) return undefined;
      const inside = specifier.slice(1);
      const [head] = inside.split("/");
      const ours = ["", ".ts", ".tsx"].some((ext) => existsSync(path.join(srcDir, head + ext)));
      return ours ? inside : undefined;
    };

    const from = layerOf(file);

    const check = (source) => {
      if (typeof source?.value !== "string") return;
      const inside = insideSource(source.value);
      if (inside === undefined || inside.startsWith("..")) return;
      const to = layerOf(inside);
      if (to === from) return;
      if (!layers.includes(to)) {
        context.report({ node: source, messageId: "unplaced", data: { layer: to } });
        return;
      }
      if (layers.indexOf(to) < layers.indexOf(from)) return;
      if (knownReversals.includes(inside)) {
        unused.delete(inside);
        return;
      }
      context.report({ node: source, messageId: "reversed", data: { from, to } });
    };

    if (!layers.includes(from)) {
      return {
        Program: (node) => context.report({ node, messageId: "unplaced", data: { layer: from } })
      };
    }

    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) => check(node.source),
      TSImportType: (node) => check(node.source ?? node.argument?.literal),
      "Program:exit"(node) {
        for (const to of unused) context.report({ node, messageId: "stale", data: { to } });
      }
    };
  }
};

export const structurePlugin = {
  rules: { "size-ceiling": sizeCeiling, "layer-direction": layerDirection }
};

const TESTS = ["src/**/__tests__/**"];

// Every UI framework a binding could target, the bindings themselves, and motion.
const FRAMEWORKS =
  "^(@flemo/)?(react|react-dom|preact|vue|svelte|solid-js|lit|@angular|motion|motion-dom|motion-utils|framer-motion)(/|$)";
const FRAMEWORKS_MESSAGE =
  "This package runs under any framework. Put framework code in that framework's binding package.";

/**
 * Bans framework imports. Part of the base config, so a package is neutral
 * unless its eslint.config.mjs starts from a framework's config.
 */
export const neutralConfig = [
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: TESTS,
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ regex: FRAMEWORKS, message: FRAMEWORKS_MESSAGE }] }
      ],
      // The rule above reads import and export statements only.
      "no-restricted-syntax": [
        "error",
        ...["ImportExpression", "TSImportType"].map((node) => ({
          selector: `${node}[source.value=/${FRAMEWORKS.replaceAll("/", "\\u002F")}/]`,
          message: FRAMEWORKS_MESSAGE
        }))
      ]
    }
  }
];

/** Whether `packageDir` holds a package that goes to npm. */
const isPublished = (packageDir) => {
  const manifest = path.join(packageDir, "package.json");
  return existsSync(manifest) && JSON.parse(readFileSync(manifest, "utf8")).private !== true;
};

/** Absolute paths of the published packages directly under `packagesDir`. */
export const publishedPackages = (packagesDir) =>
  readdirSync(packagesDir)
    .map((name) => path.join(packagesDir, name))
    .filter(isPublished);

/**
 * The structure rules for one package's shipped source.
 *
 * - `srcDir`: absolute path of the package's `src`.
 * - `layers`: folders and root files, from the bottom up. Without it the package
 *   may hold no folder that imports another one.
 * - `knownReversals`: `{ [file]: [imported path, ...] }`, upward imports that
 *   predate the rule.
 * - `ceilings`: `{ [file]: { file, functions } }`, sizes over the limits that
 *   predate the rule.
 */
export const structureConfig = ({ srcDir, layers = ["."], knownReversals = {}, ceilings = {} }) => {
  for (const file of [...Object.keys(knownReversals), ...Object.keys(ceilings)]) {
    if (!existsSync(path.join(srcDir, file))) {
      throw new Error(`eslint.config.mjs lists a structure exception for a missing file: ${file}`);
    }
  }

  const direction = (known) => ["error", { srcDir, layers, knownReversals: known }];

  return [
    {
      files: ["src/**/*.{ts,tsx}"],
      ignores: TESTS,
      plugins: { structure: structurePlugin },
      // The import plugin reads only .js files unless told otherwise, and then
      // `import/no-cycle` passes without looking at anything.
      // Other packages cannot be part of a cycle here, and parsing their type
      // definitions took more than half of the rule's time in devtools.
      settings: {
        "import/extensions": [".ts", ".tsx"],
        "import/ignore": ["/node_modules/", "/dist/"]
      },
      rules: {
        "import/no-cycle": "error",
        "structure/layer-direction": direction([]),
        "structure/size-ceiling": "error"
      }
    },
    ...Object.entries(knownReversals).map(([file, known]) => ({
      files: [`src/${file}`],
      rules: { "structure/layer-direction": direction(known) }
    })),
    ...Object.entries(ceilings).map(([file, ceiling]) => ({
      files: [`src/${file}`],
      rules: { "structure/size-ceiling": ["error", ceiling] }
    }))
  ];
};

/**
 * The structure rules as a published package gets them before it configures
 * anything. ESLint runs in the package's own directory.
 */
export const defaultStructureConfig = (packageDir) =>
  isPublished(packageDir) ? structureConfig({ srcDir: path.join(packageDir, "src") }) : [];

/** `{ [path inside src]: code }` for a package's shipped source. */
export const readShippedSource = (srcDir) =>
  Object.fromEntries(
    readdirSync(srcDir, { recursive: true })
      .map(toPosix)
      .filter((file) => /\.[cm]?[jt]sx?$/.test(file) && !file.split("/").includes("__tests__"))
      .map((file) => [file, readFileSync(path.join(srcDir, file), "utf8")])
  );

/** Component files that are not `<Name>/<Name>.tsx` beside an `index.ts`. */
export const findMisplacedComponents = (sources) =>
  Object.keys(sources).filter((file) => {
    if (!/\.[jt]sx$/.test(file)) return false;
    const folder = path.posix.dirname(file);
    const name = path.posix.basename(file).replace(/\.[jt]sx$/, "");
    return path.posix.basename(folder) !== name || !(`${folder}/index.ts` in sources);
  });

const DISABLE_COMMENT = /(?:\/\/|\/\*)\s*eslint-disable(?:-next-line|-line)?(?![\w-])([^\n]*)/g;
const TS_SUPPRESSION = /(?:\/\/|\/\*)\s*@ts-(?:ignore|nocheck|expect-error)(?![\w-])([^\n]*)/g;

/**
 * Suppressions that do not say what they silence and why, as `file:line text`.
 *
 * ESLint cannot check this itself: a bare `eslint-disable` would silence the
 * rule that reports it.
 */
export const findUnexplainedSuppressions = (sources) =>
  Object.entries(sources).flatMap(([file, code]) => {
    const at = (match) =>
      `${file}:${code.slice(0, match.index).split("\n").length} ${match[0].trim()}`;
    const explained = (text) => text.replace(/\*\/.*$/, "").trim();

    return [
      ...[...code.matchAll(DISABLE_COMMENT)].filter(
        ([, rest]) => !/^[\w@/-]+(?:\s*,\s*[\w@/-]+)*\s+--\s+\S/.test(explained(rest))
      ),
      ...[...code.matchAll(TS_SUPPRESSION)].filter(
        ([, rest]) => !/^(?:--|:)?\s*\w/.test(explained(rest))
      )
    ].map(at);
  });
