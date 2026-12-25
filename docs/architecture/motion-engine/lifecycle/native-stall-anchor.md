# Native stall anchor

`packages/core/src/core/engine/nativeStallAnchor.ts` corrects the clocks of compiled animations that the browser presents from the main thread. Without a correction, a blocked main thread ages the clock while nothing is presented, and the motion jumps ahead. See [transition routing](../../driver-routing.md) for when the engine may touch a clock at all.

The contracts below are asserted in `packages/core/src/core/engine/__tests__/nativeStallAnchor.test.ts` (not executed for this assessment). The suite uses fabricated animations and hand-fed animation frames, so it does not establish real browser presentation or which engine paths call each function.

## Watching for stalls

`watchNativeStalls(getElements, onStall?)` compares the gaps between animation frames:

- A gap within `NATIVE_STALL_STEP_MS` shifts nothing.
- A longer gap moves `startTime` forward by the excess over that step and reports the excess to `onStall`.
- Only running flemo animations with a resolved `startTime` shift. Consumer animations, paused animations, and pending ones are left alone.
- Every element is searched with `{ subtree: true }`. The covered screen must shift with the active one, or it would jump by the stalled span.
- When two watchers cover the same animation in the same frame, it shifts once.
- Null elements and elements without `getAnimations` are skipped.
- After detaching, a frame callback that was already dispatched does nothing.

## Anchoring the start

`anchorNativeTransitionStart(getElements, onShift?, holdFirstFrame?, firstTickOnly?)` protects a newborn clock from the work done around the release. By default it runs in these steps:

1. **Hold.** The first tick moves each fresh clock 4000 ms into the future (`START_HOLD_GUARD_MS`, as named in the suite), so the `from` pose shows during the block.
2. **Restore.** The next tick removes the guard. The clock keeps its original progress plus the elapsed gap, capped at `NATIVE_STALL_STEP_MS`. `onShift` receives any time given back.
3. **Watch.** A block that lands just after the restore is also rewound beyond one step. The first such rewind ends the watch. Otherwise the watch ends by itself after a bounded window.

Further contracts:

- On a healthy transition, the hold and restore cancel out, and `onShift` is not called.
- A pending clock, whose `currentTime` and `startTime` are both null, is held at its timeline's current time plus the guard.
- Detaching between hold and restore removes the guard, with the one-step allowance. The clock is never left in the future.
- An animation that is already mid-transition is never touched, and the same animation is never anchored twice.

### Modes

- `holdFirstFrame = false` skips the hold and only rewinds, one frame late. The test title associates this mode with `REPLACING`.
- `firstTickOnly = true`, tested with the hold off, rewinds excess aging on the first tick and then stops. A clock aged by less than one step is unchanged. There is no later watch, because the source comment says that capped animation-frame gaps under Low Power Mode are not presentation gaps.

## Pausing to the first frame

`holdNativeClocksToFirstFrame(scope, getElements, onHeld?)` pauses newborn clocks in the release's microtask, before the frame can paint. It plays them on the next frame and calls `onHeld` once.

- Clocks that have already aged are left alone.
- Disposing before the resume frame plays the held clocks, does not call `onHeld`, and cancels the internal backstop. The source comment gives the backstop as one second.

## Arming against the release

`armTransitionStartAnchorAtRelease(scope, getElements)` and `holdNativeClocksToFirstFrame` both wait for `data-flemo-anim-hold` to become `"false"` on the scope. They must handle both orders, because missing either one leaves the transition with no anchor:

- If the release has already happened when they are armed, they engage without waiting for a mutation.
- A change to another paused value, such as `"park"` or `"park-under"`, is still a hold and does not engage them.
