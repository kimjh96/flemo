# Invisible animation hold

`createInvisibleAnimationHold(scope)` in `packages/core/src/core/engine/invisibleAnimationHold.ts` pauses consumer animations that nobody can see while a transition runs. It returns a release function that resumes them. See [release and transition](transition.md) for when the engine arms it.

The contracts below are asserted in `packages/core/src/core/engine/__tests__/invisibleAnimationHold.test.ts` (not executed for this assessment). jsdom has no `getAnimations`, so the suite uses fabricated animations. It does not establish real browser behavior.

## What is paused

A running animation is paused when its target is invisible, either directly or through an ancestor inside the scope. The suite tests invisibility only through `opacity: 0`.

These animations are left alone:

- Animations on visible targets.
- flemo's own animations, tested with a `flemo-screen-` animation name.
- Animations that are already paused or finished. Release therefore does not start an animation that the consumer had paused.
- Animations with no target.
- Animations whose target is in a document without a view. Such a target is treated as visible.

At most `MAX_HELD_ANIMATIONS` animations are held.

## When it scans

- The first scan runs one animation frame after arming, because the arming commit's styles apply after the call. Without `requestAnimationFrame`, it runs immediately.
- A DOM mutation in the scope schedules another scan. This catches a skeleton that is reinserted during the transition and starts a new animation. Animations already held are not paused again.
- A mutation that arrives before the scheduled scan shares that scan.
- Without `MutationObserver`, the first scan still runs, but later commits are not covered.

## Release and failure handling

- Release resumes the held animations and stops watching. Releasing before the first scan cancels it.
- An animation whose `pause()` throws is skipped.
- An animation whose `play()` throws at release does not stop the others from resuming.
- Where `getAnimations` does not exist, the hold does nothing.
