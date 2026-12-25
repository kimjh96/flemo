# Code structure

How shipped source is divided, and what checks it. The rules cover every published package under `packages/`, found by its `package.json`, so a new package is covered without being added to a list. Tests, private packages and `apps/web` are outside the size, direction and cycle checks.

| # | Rule | Checked by |
| --- | --- | --- |
| 1 | A framework-neutral package imports no UI framework and no motion runtime. | lint |
| 2 | No runtime import cycle, and no new import from a lower folder to a higher one. | lint |
| 3 | A file and a function each stay within a set number of lines of code. | lint |
| 4 | A framework binding holds rendering, event wiring, lifecycle and reflecting state. | review |
| 5 | A file changes for one reason. | review |
| 6 | Each component has its own folder with an `index.ts`. | test |
| 7 | A comment that silences a check names the rule and gives the reason. | test |
| 8 | A pull request that moves structure changes no behavior. | review |

The checks live in `packages/eslint-config/structure.mjs`. Lint runs them inside each package, and `packages/eslint-config/structure.test.mjs` proves that each one fails on a planted violation and that every published package has them on.

## What each rule means

**Neutral packages.** A package is neutral when its `eslint.config.mjs` starts from `@flemo/eslint-config`. A binding starts from its framework's config, as `@flemo/react` does with `@flemo/eslint-config/react`. A neutral package that ships one framework entry point allows it for that file only, as `@flemo/devtools` does for `src/react.ts`.

**Direction.** Each package lists its folders from the bottom up as `layers` in its `eslint.config.mjs`. A file may import from its own folder and from anything listed before it. Type imports count: a type that two folders need belongs in the lower one. Cycles count runtime imports only. A package with no `layers` may not have folders that import each other, so the first such import asks for the order.

**Size.** The limits are `MAX_FILE_LINES` and `MAX_FUNCTION_LINES` in `packages/eslint-config/structure.mjs`, with the reason for each number. They are written nowhere else. Comments and blank lines are not counted. A nested function counts toward the function around it. When code reaches a limit, divide it by responsibility, not by line count. Code within the limits still needs dividing when it holds two responsibilities.

**What belongs in a binding.** Ask whether a second framework's binding would have to copy the code. If it would, the decision belongs in core: which state a transition is in, when each step runs, and in what order. The binding then calls it.

**Suppressions.** Write `// eslint-disable-next-line <rule> -- <reason>` or `// @ts-expect-error <reason>`. When a whole file has a standing reason, such as a development notice whose destination is the console, allow it for that file in `eslint.config.mjs` instead.

## Code that was already over

Exceptions that predate the rules are listed beside the rule they break. No entry may be added, and an entry the code no longer needs fails, so an improvement cannot be undone later.

- `ceilings` in a package's `eslint.config.mjs` gives each file and function over its limit a ceiling: its size rounded up to the next multiple of `CEILING_STEP`, also set in `structure.mjs`. Code over a limit should not grow. The room under a ceiling is there so that lint does not stop a small fix, not to hold new code. Lint fails above the ceiling, and asks for a lower one only when the code has shrunk enough to fit a lower multiple.
- `knownReversals` in the same file gives the upward imports that remain.
- `KNOWN_MISPLACED_COMPONENTS` in `structure.test.mjs` gives the components without their own folder.

Do not raise a ceiling or add an entry to get a change through. If a fix cannot fit, say so in the pull request and let the maintainer decide.
