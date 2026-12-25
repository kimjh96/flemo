# Platform defaults

`resolvePlatformProfile()` in `packages/core/src/platform/profile.ts` computes the engine's per-browser decisions. The `flemo:*` overrides were removed on 2026-08-31, so the computed default is the whole behavior and there is no override to fall back on. When you change a default, update the suite that pins it.

The values below are asserted in `packages/core/src/platform/__tests__/profile.test.ts` and `packages/core/src/core/engine/__tests__/platformDefaults.test.ts` (not executed for this assessment). The suites simulate each environment in jsdom, so they establish the decision, not its effect on a device.

## Values by environment

A dash means that neither suite asserts the combination. Read `profile.ts` for those.

| Environment | `renderSettleGate` | `atomicReleaseFlip` | `deferReleaseCommit` and `parkOver` | `imageDecodeOffload` |
| --- | --- | --- | --- | --- |
| Touch WebKit | On | On | On | On |
| Touch Blink | On | - | Off | On |
| Desktop Blink, no steady-60 verdict | Off | Off | - | On |
| Desktop Blink, verified steady-60, device pixel ratio 2 | On | - | - | - |
| Desktop macOS WebKit (Safari) | On | On | Off | On |
| Other non-Blink desktop | Off | Off | - | - |

`settleGateActive()` returns the render-settle gate's value directly; the profile publishes it as `renderSettleGate`.

Passing `authoredNativeDriver: true` turns `atomicReleaseFlip` on for a non-Blink session that would otherwise have it off. It does not turn it on for Blink.

## Reasons recorded in the source

These come from the comments in the suites and in `profile.ts`:

- **Render-settle gate:** desktop Safari presents the compiled animation from the main thread, so a heavy entering mount consumes the opening unless the release waits for it. A Mac platform alone must not arm the gate, because Blink's compiled animation runs on the compositor and rides through main-thread stalls.
- **Atomic release flip:** Blink is excluded because its compositor-driven animation does not age during a main-thread gap.
- **Deferred release commit (`deferReleaseCommit`):** this moves the release reconcile out of the release frame. With it, drops right after the release fell from 61% to 32% of pushes. That figure belongs to this setting alone.
- **Park-over (`parkOver`):** this hold paints the entering tiles during the hold. The comment gives no figure for it.
- **Scope of the previous two settings:** both became defaults after one device round on a real iPhone (2026-08-20/21), and they are limited to touch WebKit, where they were measured. They are off for Blink because Blink composites the transition, so a main-thread commit never consumes a present there. The head they are shaped around is also a touch-WebKit tier.
- **Image decode offloader:** the image decides, not the device. The offloader only touches a source carrying more than `OVERSIZE_AREA_RATIO` times its display area, so it is armed wherever there is a navigator. The device gate was removed on 2026-08-23, after a Galaxy Z Flip 4 that the gate excluded janked without the offloader and was smooth with it. This supersedes the legacy-Android auto-gate described in [layered attributions](../instructions/motion-jank-postmortem/layered-attributions.md).

## Related

- [Transition routing](driver-routing.md) lists the predicates and head kits.
- [Display-interval probe](motion-engine/lifecycle/display-interval-probe.md) describes how the steady-60 verdict gets its data.
- [Image decode offloader](motion-engine/image-decode-offloader.md) describes what happens to an oversized image.
