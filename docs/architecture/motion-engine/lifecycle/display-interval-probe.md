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

Keep the arming condition explicit and tested. It was once a side effect of a driver gate that has since been removed. The source comment warns that losing it would leave the landing governor on its 60 Hz seed and the verdict without data, with no other failing test.

## Reported intervals

`reportDisplayIntervalMs(ms)` in `@platform/displayCadence` updates the value that `learnedFrameIntervalMs()` returns. These contracts are asserted in `packages/core/src/platform/__tests__/displayCadence.test.ts` (not executed for this assessment):

- A non-finite report leaves the learned interval as it was.
- Noise below the floor (600 Hz) and a stall above the ceiling, such as 100 ms, are ignored. An interval at the floor is accepted.
- A slow report, such as 33 ms, never raises the learned interval above its 60 Hz value.

## Testing

Drive the probe with a hand-fed `requestAnimationFrame` queue and timestamps. An earlier version of the end-to-end test compared the probe with a second sampler on jsdom's real clock. On a loaded runner the two sampled different late frames, and the test failed about three runs in eight with no code change.
