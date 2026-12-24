# Display-interval probe

While a transition runs, the engine samples the gaps between animation frames. The source comment in `packages/core/src/core/engine/__tests__/createTransitionEngine.steadySixty.test.ts` says this is the only cadence reading taken while a compositor animation is running. It names two consumers:

- The steady-60 desktop verdict in `steadySixtyCadence`, which feeds the settle-gate default.
- The learned frame interval, `learnedFrameIntervalMs` in `displayCadence`, which the comment calls the compiled tier's landing governor.

The verdict never selects a driver. See [transition routing](../../driver-routing.md) for how the settle gate and learned interval are used.

## Contracts

These contracts are asserted in that suite (not executed for this assessment):

- The probe arms only on Blink. A non-Blink transition produces no verdict, however many frames pass.
- It does not arm while another navigation task is also pending.
- One full window at 60 Hz does not verify steady-60. A second full window does. The source comment describes a window as two warm-up ticks followed by eight gaps, whose median is reported.
- If the transition completes before its window fills, the window is discarded. Idle gaps after the transition can also read about 16.7 ms on an adaptive panel, so they must not complete it.
- The compiled animation is never suppressed: not before verification, not after it, not at a device pixel ratio of 1, and not on touch Blink.

Keep the arming condition explicit and tested. It was once a side effect of a driver gate that has since been removed. The source comment warns that losing it would leave the landing governor on its 60 Hz seed and the verdict without data, with no other failing test.

## Reported intervals

`reportDisplayIntervalMs(ms)` in `@platform/displayCadence` updates the value that `learnedFrameIntervalMs()` returns. These contracts are asserted in `packages/core/src/core/engine/__tests__/transitionWindow.test.ts` (not executed for this assessment):

- A `NaN` report is ignored. The learned interval stays at its 60 Hz value, about 16.7 ms.
- A report of 8 ms gives a learned interval of about 8 ms.

The test title also says that non-finite samples in general are ignored and that intervals are clamped. The suite tests only `NaN` and does not exercise any clamp bound. Read `displayCadence.ts` for the limits.

## Testing

Drive the probe with a hand-fed `requestAnimationFrame` queue and timestamps. An earlier version of the end-to-end test compared the probe with a second sampler on jsdom's real clock. On a loaded runner the two sampled different late frames, and the test failed about three runs in eight with no code change.

## Evidence boundary

One test title says that a single high-refresh median latches the session's verdict. Its only assertion is that the compiled animation is not suppressed, so this suite does not prove the latch. Read `steadySixtyCadence.ts` for the verdict rules.
