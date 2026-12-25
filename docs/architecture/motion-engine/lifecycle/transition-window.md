# Transition window

`packages/core/src/core/engine/transitionWindow.ts` is a global latch that says whether a navigation is in transition. Code outside the engine's drive uses it to defer visible work, such as image reveals, until the transition is at rest.

## Latch contracts

These contracts are asserted in `packages/core/src/core/engine/__tests__/transitionWindow.test.ts` (not executed for this assessment):

- `beginTransitionWindow()` opens a window and returns its release function.
- Windows nest. `transitionWindowActive()` becomes false, and idle callbacks run, only after every window is released.
- Releasing the same window twice has no further effect. The test title explains that the composed release can run once per path.
- `onTransitionWindowIdle(callback)` runs the callback immediately if no window is open. Otherwise the callback runs once, when the last window is released.

`resetTransitionWindowForTests()` clears the latch between tests.

## Engine wiring

The same suite asserts two points of one sequence:

- After an active `REPLACING` drive, the window is open.
- After that drive is disposed and an active `POPPING` drive interrupts it, the window is closed by the time the second drive returns.

The suite does not check the window between the disposal and the interrupting drive. Its source comment says that the hold outlives the drive. A related case, disposing and driving the same transition again while the scope stays connected, is attributed to `createTransitionEngine.abandonedHolds.test.ts` in [binding lifecycle](../binding-lifecycle-and-dom-protocol/binding-lifecycle.md).

The test title mentions the landing, but the window is closed there by an interruption, not by an ordinary landing. See [completion](completion.md) for the landing sequence.

## Consumers

- [Image decode offloader](../image-decode-offloader.md) defers probes and reveals.
- [Layer settle hold](layer-settle-hold.md) defers layer demotion.
