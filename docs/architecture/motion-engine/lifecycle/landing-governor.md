# Landing governor

`governedEasingForMotion(motion, box, dpr, frameIntervalMs)` in `packages/core/src/core/engine/landingGovernor.ts` reshapes the easing of a compiled slide so its slow tail does not crawl below one device pixel per frame. It returns a CSS `linear()` easing, or `null` to leave the authored easing alone.

The contracts below are asserted in `packages/core/src/core/engine/__tests__/landingGovernor.test.ts` (not executed for this assessment), except where a section names another suite. The suite checks the returned string, not browser presentation.

## Reshaped curve

Per the source comment, the curve follows the authored easing until velocity drops below one device pixel per frame inside the engagement range. It then covers the remaining distance at exactly that velocity and rests early. The suite asserts that the result reaches 1 before 100% and holds it. For a 1400 px wide, 0.7 s Cupertino slide at 120 Hz, that point falls between 80% and 100%.

Keep this as one animation with a reshaped easing. The source comment records that overlaying a second animation demoted the whole transition to the main thread (`compositeFailed=64`, `kTargetHasIncompatibleAnimations`).

## When it declines

Every channel of the transition shares the one easing, so the governor returns `null` for anything it cannot reason about:

- A channel other than translation changes, such as opacity. A channel whose value stays constant does not veto.
- The easing overshoots. An easing that undershoots at the start can still be governed, and the output never contains a negative zero.
- `from` or `to` is missing or not an object, or an endpoint does not resolve to a number, such as a `calc()` value.
- The duration is not positive, or the frame interval is zero or `NaN`.
- The travel is tiny, such as 8 px.
- The curve is slow from the first frame, so there is no fast phase to preserve.
- The distance left at the engagement point is above the engagement range, or is at or below one device pixel. A narrow box, a short duration, or a slow cadence such as 30 Hz can each cause the second case.

A device pixel ratio that is zero, negative, `NaN`, or infinite is treated as 1 and does not cause a decline.

## Stamping the easing on participants

`holdParticipantLayers` in `packages/core/src/core/engine/participantLayers.ts` writes the governed easing to inline `animation-timing-function` when it pins layer promotions. The source comment says the easing rides the same lease as the promotion, so a superseded stamp can be released instead of bending the next variant's curve.

These contracts are asserted in `packages/core/src/core/engine/__tests__/participantLayers.test.ts` (not executed for this assessment):

- The scope and its riding bar receive the same easing string. They run the same keyframes, so different easings would make them drift apart.
- A Part is governed from its own motion and box, not the screen's. It can receive an easing while its screen receives none. It is still not promoted with `will-change`.
- Where the governor does not engage, no easing is written.
- `releaseParticipantLayers` does not throw for null or undefined bars, or when it is given no participants at all.

The suite engages the governor on touch Blink at 120 Hz. The source comment says that WebKit, and Blink at 60 Hz, keep the authored easing.

The suite does not assert the decorator's promotion, although a test title names it. It also does not check the styles left after release. See [layer settle hold](layer-settle-hold.md) for those contracts.

## Not used on desktop

Desktop compiled transitions play the authored curve untouched. Comments in `packages/core/src/core/engine/__tests__/transitionWindow.test.ts` record that the desktop governor was removed on 2026-08-18: its steps of one device pixel were visible as a stutter on pop, and removing it fixed the stutter. The governor remains a touch-tier mechanism only.

That suite asserts that a desktop Blink push on a 1200 px wide scope leaves the inline `animation-timing-function` empty, both at an 8.3 ms learned interval and at 60 Hz (not executed for this assessment). The title of the 8.3 ms case still says that the governor reshapes the easing. Trust the assertion, not the title.

## Related

- [Display-interval probe](display-interval-probe.md) describes the learned frame interval.
- [Participants and spans](participants-and-spans.md) describes when the engine releases a governed inline easing.
- [Layered attributions](../../../instructions/motion-jank-postmortem/layered-attributions.md) explains the resampling problem this mitigates.
