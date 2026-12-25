# Agent-guidance scorer contract

`evals/flemo-agent-guidance/score/contract.mjs` defines what the agent-guidance scorer may know about a submission. See `evals/flemo-agent-guidance/README/scoring.md` for how to run the scorer.

## Roles

`ROLES` lists the eleven `data-eval` roles every task prompt requires, in prompt order: `app-home`, `app-detail`, `local-list`, `local-filter`, `shared-header`, `shared-title`, `shared-action`, `shared-object`, `shared-text`, `overlay`, and `overlay-close`. Criteria are written against these roles plus the `data-flemo-*` attributes the engine publishes. They are never written against a submission's components, routes, class names, or file layout.

## Actions

`ACTIONS` lists two destinations that the prompts name as destinations, not as elements:

- `open-detail-from-local`: the control inside the local panel that opens the outer detail screen (`app-detail` is opened from `local-list`).
- `open-overlay`: the control that opens the overlay.

The scorer requests each action by name, the same way it requests a role, and falls back to the contract attribute `[data-eval="<name>"]`.

## Selector resolution

`resolve(map, name)` returns a selector and an optional text label for a role or action:

- With no map, or no map entry for that name, the selector is `[data-eval="<name>"]` and the text is null.
- A string entry is used as the selector.
- An object entry supplies `selector` and `text`, for a control that an app labels rather than marks. A missing `selector` falls back to the `data-eval` attribute, and a missing `text` becomes null.

## Map coverage

`required()` returns all eleven roles followed by both actions. A rehearsal map must cover every one of these names. The source comment says this lets a missing entry be reported before a run. The code that performs that check is not part of this module.

A map only says where each role or action is. It never adds a role and never changes what a criterion asserts. A scored run passes no map.
