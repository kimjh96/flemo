# Workspace commands

Run workspace commands from the repository root. The root `package.json` declares the required Node.js range in `engines.node` and the pnpm version in `packageManager`. CI installs dependencies with `pnpm install --frozen-lockfile`.

- [Development and validation](workspace-commands/development.md)
- [Formatting and hooks](workspace-commands/formatting.md)
- [Release entrypoints](workspace-commands/release.md)
- [Evaluation entrypoints](workspace-commands/evaluation.md)
