# Agent-guidance self-test target

`evals/flemo-agent-guidance/score/selftest.mjs` checks that each scorer criterion separates a good build from a broken one. See `evals/flemo-agent-guidance/README/scoring.md` for how to run it.

## Arguments

The usage is `selftest.mjs --url <url> [--map <json>]`. `--url` is required; without it the script prints its usage and exits with code 2. `--map` is optional. When given, the script reads it as a JSON rehearsal map. Without it, roles and actions resolve to their `data-eval` contract attributes.

## Which application it targets

The self-test targets this repository's composition bench, addressed through the rehearsal map, only because the bench is the only flemo app that exists before the first submission. Once submissions exist, the same self-test runs against one of them instead of the bench.

## Outcome

Every criterion must pass the untouched build, and every seeded defect must be caught by the failure text its criterion registers. The script exits with code 1 when any check fails.
