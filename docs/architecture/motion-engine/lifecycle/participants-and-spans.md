# Participants, spans, and status reports

These contracts are asserted in `packages/core/src/core/engine/__tests__/createTransitionEngine.branches.test.ts` (not executed for this assessment), except where a section names another suite. The suite runs in jsdom, so it does not establish real browser presentation.

## Status reports to the binding

The engine reports through the setters injected by the [binding](../binding-lifecycle-and-dom-protocol/binding-lifecycle.md):

- A `REPLACING` pass with `isActive: false` calls `setReplaceTransitionStatus("PENDING")` when `prevTransitionName` differs from `transitionName`. `packages/core/src/core/engine/__tests__/createTransitionEngine.test.ts` asserts this.
- An active `COMPLETED` pass calls both `setDragStatus("IDLE")` and `setReplaceTransitionStatus("IDLE")`.

An `IDLE` pass, or a `PUSHING` pass without a scope, does not read the task ID.

## Layer promotion

`packages/core/src/core/engine/__tests__/layerSettleHold.test.ts` asserts which participants are promoted (not executed for this assessment).

Each participant is promoted with inline `will-change` only if its own definition animates in the current variant:

- The scope, riding bars, and decorator can be promoted. A nonriding bar is not.
- A decorator whose variant is motionless is not promoted, even while its screen is.
- No Part is promoted, whatever it animates. The test comment records that Safari presented a promoted Part at its static opacity, so a departing glyph never faded. The compiled rule and the inline promotion must agree on this.

Promotion outlives the COMPLETED commit. The layer is demoted `LAYER_SETTLE_MS` later, once the transition window is closed.

## Cleanup at COMPLETED

- An active pass removes skip markers from the scope and decorator.
- A passive pass strips inline pose writes from the scope, the decorator, and this screen's Parts, including Parts outside the scope. It leaves a nested screen's Parts to that screen's engine.
- A passive pass leaves an untracked bar write in place, because bars are shared with other writers. See [inline leases](../inline-leases.md).
- A passive pass with no elements is safe.

## Gate reports and choreography span

Before the hold releases, the engine calls `TaskManager.markGateHeld(taskId)`. On release it calls `anchorGate(taskId, span + 1500)`, where the span is the longest participant's motion in milliseconds. Without a task ID, it does neither. See [the task queue](../task-queue.md) for the backstop.

Span membership:

- Parts on the opposite screen count. Membership follows the `data-flemo-router` marker, not DOM structure, because each screen has its own wrapper.
- Parts marked for another Router do not count, including a persistent Part that carries its own marker.
- The transition's authored decorator counts, even if `getElements` returns no decorator element.

After the screen's clean `animationend`, resolution waits until the longest Part finishes. No fixed cap cuts a Part that is much longer than its screen.

## Which signal resolves the task

- The end listener accepts the base animation name and the head-tier names suffixed `-gov` and `-deskhead`. Missing a suffix would leave the watchdog to replay the whole transition.
- Decorators and registered Parts vote in the [perceptual cut](perceptual-landing.md). A longer analyzable Part delays the cut. An unanalyzable motion, such as a decorator `filter` or a Part `scale`, vetoes it. An unregistered Part neither delays nor vetoes.
- If the active variant has no motion but the passive one does, the task resolves after the passive span plus a margin when no finished participant animation is observed first. Under the still-screen rule below, this timer is the fallback, not the preferred signal. It starts only once the hold is released, and disposing the pass cancels it.
- If neither side animates and no other participant, such as a morph camera, is moving, the task resolves on a microtask.

### Still screens land on the real end

The header of `packages/core/src/core/engine/__tests__/createTransitionEngine.stillLanding.test.ts` states the general rule: a still screen's transition lands on its participants' real end, not on the wall-clock span. The span is armed at the release commit, before the motion starts, so it carries a margin. Landing on it held the last motion frame still for that margin; the comment records 40 to 70 ms on desktop Chrome for every container transform. The span remains only as a backup for an end that never comes.

The suite asserts the rule for one participant, a morph camera beside a screen whose variants have zero duration (not executed for this assessment):

- After the camera animation's `finished` promise resolves, the task resolves `landingClearFrames()` animation frames later. The span timer does not resolve it again.
- If the camera animation is cancelled, no landing frames are scheduled and the span resolves the task. For a 400 ms camera, that is 450 ms after the drive.
- If the span fires first, a later finish does not resolve the task again.
- Disposing the pass cancels pending landing frames and the span, so nothing resolves.

The suite does not assert the rule for a moving passive screen, Part, or decorator. Read `createTransitionEngine.ts` to confirm which animations it observes before relying on the rule for them.

## Arrival hold

The hold covers the screen being revealed: the active screen on `PUSHING` and the passive screen on `POPPING`. The passive screen on `PUSHING` is never held. The hold is armed from the first transitional pass, before the animation hold releases.

Held content stays held past the motion's visual rest point and lands two frames after COMPLETED, or immediately without `requestAnimationFrame`. A new transition lands it synchronously, whether it interrupts a running transition or arrives while a landing is pending.

Invisible consumer animations on the revealed screen are paused at the first scan, one frame after arming. When an interrupting transition consumes the arrival hold, they resume synchronously in the same pass. The suite does not directly assert when they resume after an ordinary completion.

## Clock and easing edge cases

- When a transition interrupts one with a governed inline easing and its own variant cannot be governed, the engine releases that easing at the start of the pass. The consumer's original value returns.
- If the environment reports a device pixel ratio of 0, the governed easing uses 1.
- With `driver: "native"` on a non-Blink engine, a main-thread stall shifts the `startTime` of running flemo animations forward. The sweep covers the whole document, so the opposite screen shifts too, and it runs even without a task ID. Default transitions keep their clocks untouched; see [transition routing](../../driver-routing.md).
