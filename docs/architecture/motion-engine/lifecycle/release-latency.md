# Release latency sampling

The engine learns, per navigation status, how long a release takes to reach a frame. `learnedReleaseLatencyMs(status)` in `@platform/releaseLatency` returns the learned value, or `null` before any sample exists.

## Only the release run may report

`driveScreenLifecycle` runs at the staging commit, while the animation hold is on, and again at the release. These contracts are asserted in `packages/core/src/core/engine/__tests__/createTransitionEngine.releaseLatency.test.ts` (not executed for this assessment), using an active `POPPING` pass:

- A pass with `animHoldReleased: false` records no sample.
- A pass with `animHoldReleased: true` records the latency to the next animation frame.

The test comment records why. A transition's head is decided from the latency seen this session. A sample taken at staging measured a paused, parked frame and came out too short. The release run then dropped the head that the staging run had applied, which swapped every participant's animation at the release.

Do not move sampling earlier than the release, and do not let a new sample change the head decision between the staging and release runs of one transition.

## Evidence boundary

The test establishes when a sample is taken. It does not establish which platforms use the value, the threshold that keeps or drops a head, or how samples are combined. Read `releaseLatency` and `transitionRouting.ts` for those. See [transition routing](../../driver-routing.md) for head kits and lengths.
