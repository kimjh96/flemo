# Navigation task queue

This describes the supplied `packages/core/src/core/TaskManager.ts` and its tests in `packages/core/src/core/__tests__/TaskManager.test.ts`. No tests were run for this assessment. See [the single-resolution contract](resolution.md) for which paths may resolve a task.

## Serial lanes

Tasks run one at a time within a lane, keyed by the `scope` option of `addTask`. If `scope` is omitted, the task joins `BROWSER_HISTORY_LANE` (`"browser-history"`). All Routers that share `window.history` take turns in that lane. A Router with its own isolated stack, such as `history="memory"`, should pass its own key. Its tasks then never wait on another lane's open gate, and other lanes never wait on its gate. APIs keyed by task ID (`resolveTask`, `markGateHeld`, `anchorGate`, and gate phases) are global, so a resolver does not need to know the lane.

## Parked tasks and the gate backstop

A task with `control.manual`, `control.signal`, or a `control.condition` that is not yet met parks as `MANUAL_PENDING` or `SIGNAL_PENDING`. While it is parked, later tasks in the same lane wait. If `control.maxLifetimeMs` is set, a backstop force-resolves the parked task after that time. A normal `resolveTask` clears the backstop. `TRANSITION_GATE_BACKSTOP_MS` is `1200`.

- `markGateHeld(id)`: the hold exists but the motion has not started. When the backstop fires, it re-arms instead of resolving, at most `MAX_HELD_GATE_REARMS = 2` times. It never changes an anchored gate back to held.
- `anchorGate(id, minLifetimeMs?)`: the motion starts now. The first anchor restarts the backstop with `max(maxLifetimeMs, minLifetimeMs)`, so a long authored motion is not cut short. Later anchors do nothing.
- Gate phases are removed when a task finishes, so a reused ID starts with no reported phase.

## Handover between tasks

After a task finishes, the next queued task wakes on the next animation frame. This keeps one transition's teardown and the next one's opening out of the same commit. Without `requestAnimationFrame` (SSR or a non-browser embedder), the queue wakes immediately. A 100 ms poll is the fallback if a wake notification is missed.
