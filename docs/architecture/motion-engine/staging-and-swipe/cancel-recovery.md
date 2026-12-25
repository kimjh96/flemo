# Compiled-animation cancellation

`cancelResume.ts` in `packages/core/src/core/engine/` provides `wireCancelResume`. Task-resolution ownership remains the caller's responsibility.

## Cancellation filtering and termination

`wireCancelResume` listens for cancellation of the configured element and matching transition animation name. It ignores:

- Other targets and names.
- Synchronous events during its own restart.
- Announced expected cancellations.
- Cancellations with a live matching successor that is neither idle nor finished.

The successor check prevents keyframe swaps or asynchronously delivered restart cancellations from repeatedly consuming the recovery budget.

`RESUME_BUDGET` is four; callers supply budget accounting and liveness. A dead participant or exhausted budget invokes `onTerminal`. A positive-duration animation also terminates when its active elapsed time has reached its duration.

## Resume position and delay

The resume position comes from `animationcancel.elapsedTime`, clamped to nonnegative milliseconds. This is active-phase time, excluding authored delay. Recovery drops the animation, forces reflow, and restores the compiled rule:

- At zero active elapsed time, restart without changing the inline delay. The authored delay replays in full because the event provides no position within its delay phase.
- After active motion begins, lease `animation-delay` under the configured writer and set it to the negative active elapsed time. Do not add the authored delay again.
- Dropping the animation uses the `animation` shorthand, which also resets an inline `animation-delay`. Read and lease that value before the drop, or the consumer's original is lost.
- A zero-duration variant bypasses the positive-duration end test so delay-only authoring can replay.

Detaching restores a rejoin delay written by this controller through the inline lease, preventing interruption from carrying that offset into a later transition. The watchdog's `fullRestart` explicitly removes the inline delay and restarts from the compiled beginning.

## Engine wiring contracts

These contracts are asserted in `__tests__/createTransitionEngine.cancelResume.test.ts` (not executed for this assessment):

- The engine wires recovery for the scope, riding bars, the decorator, and registered Parts that animate in the current variant. A nonriding bar, an unregistered Part, or a decorator whose definition resolves no motion is not wired. Disposing the pass detaches the wiring.
- When a cancellation arrives past the active duration, nothing restarts. The active scope resolves its task; a passive scope resolves nothing.
- An active scope carrying the skip marker, as after a committed swipe, does not restart. It concedes and resolves its task.
- `expectAnimationCancel` covers one cancellation. The next one is treated as a real loss and resumes.
- When a resumed animation is cancelled again, `elapsedTime` already includes the earlier progress, so the new delay replaces the old one instead of adding to it.

## Watchdog timing

The active scope's watchdog first fires at the motion span plus 250 ms, or later by the birth hold when one applies. A cancellation resume does not move that deadline. When it fires, the watchdog reads the scope's own animation with `readTransitionClock` and acts on what it finds:

- `running`: it re-arms for the time left plus 250 ms and restarts nothing.
- `finished`: it waits one frame for a queued `animationend`, with a `LANDING_CLEAR_FALLBACK_MS` timer as the fallback, then resolves the task without a replay.
- `lost`: it replays the animation once from `from` and re-arms for a window of the original length. If the animation is lost again at that deadline, it resolves the task.

The same suite asserts the two `lost` windows and that a resume leaves the deadline alone. `__tests__/createTransitionEngine.stalledWatchdog.test.ts` asserts all three states. See [resolution](../resolution.md) for what counts as `lost`.

## Replace with a suspended mount

A bottom-tab `replace` crossfades the leftover screen and the entering screen. The header of `__tests__/createTransitionEngine.replaceSuspenseCut.test.ts` records a past iOS Safari regression: the entering screen's feed suspended during mount, the fallback commit invalidated the screens' compositor layers, and WebKit cancelled both running animations without an `animationend`. Two engine defects turned that into a single-frame cut:

- Recovery was wired only on the active screen, so the exit fade died.
- The active screen had one restart. A rapid second cancellation resolved the task before either fade painted.

The suite asserts these contracts for a `REPLACING` crossfade (not executed for this assessment):

- The passive scope restarts its cancelled fade and resolves nothing.
- Two cancellations in quick succession on the active scope do not resolve the task.
- Each side restarts up to four times. A fifth cancellation resolves the task on the active side. On the passive side it only stops further restarts.
- Without cancellations, a normal `animationend` on the active scope resolves the task once, after the presentation deferral.

### Do not diagnose this from a jsdom suspended mount

The suite dispatches synthetic cancellations instead of suspending a real mount. Its maintainer note warns future suspended-mount tests not to chase a harness artifact: jsdom with `act` withholds a suspended commit's passive effects, so the animation hold never releases in the harness. That is not the on-device cause. The note points to the git history of `ScreenMotion.suspendedMountEffects.test.tsx`.
