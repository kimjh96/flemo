# Swipe lifecycle

`createSwipeController.ts` in `packages/core/src/core/engine/` manages swipe recognition, following, release, and cleanup. Its binding supplies live configuration, readiness, elements, navigation, and optional gesture callbacks, forwards pointer events, and calls `abandon` when the screen unmounts or freezes.

## Recognition and pointer lifetime

Ignore secondary pointers and non-left mouse buttons. A new eligible primary pointer abandons stale gesture state before testing readiness.

Intent resolves once after 8 CSS pixels: motion must be positive on the declared axis and exceed cross-axis movement by more than 3:1. Rejected intent is not reconsidered in the same pointer stream. Scrollable discovery and edge conditions further constrain acquisition; a viewport scroll height above `SWIPE_SCROLL_LIMIT_PX` (10) blocks starting or following.

An acquired gesture captures the pointer and suppresses native selection and drag events. Pointer release, cancellation, rejected start, and abandonment remove that suppression. Lost capture cancels only when its target is the owning scope; a child's bubbling capture-transfer event must not cancel a newly acquired touch gesture.

## Following and participant readiness

The previous screen is resolved from the immediately preceding sibling container. Own-child queries keep bar and decorator lookup from selecting nested Router chrome. Shared-bar metadata has a DOM fallback while registration catches up. Riding shared bars resolve percentage vertical travel against the screen's height; layer riders retain their own targets.

Declared screen dragging stages both screens and their riding bars as scrubbed motion. Optional drag destinations can supply intermediate stops while retaining the pop clock as the release ceiling. Inline hooks cannot also write scrub-owned screens or bars; their other targets remain writable.

The controller samples velocity on every pointer move over an 80 ms window, but follows only the latest pending event once per animation frame. Progress uses the dragged screen's axis span, with a viewport fallback, and clamps travel from zero to that span. Part and decorator hooks receive 0 to 100; the morph callback receives 0 to 1. Screen-specific progress drives automatic riders, whose phase includes the corresponding screen's easing and duration.

A frozen returning screen delays following until it is displayed and a subsequent frame can run, capped at 200 ms. A screen already displayed at acquisition needs no reveal wait. Release flushes pending follow synchronously and bypasses the reveal hold.

Bar-part staging, automatic part riders, and decorator riders have separate readiness conditions. A drag keeps navigation status at COMPLETED, so it must stage covered bar parts itself. Failed staging is retried as the screen becomes measurable. Automatic riders are rearmed when their nodes become stale; a pure addition alone does not trigger this mechanism. Riders staged together are rearmed together, so `packages/core/src/core/engine/keepRidersStaged.ts` cancels the old staging first. A rider that was not replaced would otherwise keep the drag's paused animation after the navigation. Parts with authored swipe hooks retain hook ownership.

Decorator lookup can recover a disconnected previous handle through an own-child lookup or owner attribute query. Automatic collection chooses one decorator per side, preferring supplied or resolved handles; it does not iterate every owner-matched copy. A screen ID is unique only within its Router, and every Router's first screen is `root`, so the owner query also compares `ROUTER_ATTR`. Without it, a swipe in a nested Router with an open `<Layer>` moves the outer screen's decorator. The owner query and the decorator riders are in `packages/core/src/core/engine/decoratorRiders.ts`. Promotions track decorator elements so replacements can also be released.

A screen can also replace its decorator while the finger rests, when its first `<Layer>` opens or its last one closes. No pointer event reports that, so each followed frame publishes, through the `setDecoratorFollower` config, a function that repeats the decorator's part of that frame. It calls the decorator's `onSwipe` again with the same progress, arms riders for the new element, and scrubs them to the same point. A decorator's `onSwipe` can therefore run more than once for one progress value. Screens, bars and parts are not touched. The release withdraws the function. A decorator replaced while the release settles continues that settle instead, as described in [overlays](../../react-binding/screen-motion/layout-overlays-and-gestures/overlays.md). `packages/core/src/screen/decoratorFollower.ts` keeps one follower per Router scope, `packages/core/src/core/engine/createSwipeController.ts` publishes it, and `packages/core/src/core/engine/__tests__/createSwipeController.decoratorReplacement.test.ts` covers it.

## Automatic rider eligibility

A rider's motion comes from its own part or decorator definition, not from the screen transition's poses. A comment in `__tests__/createSwipeController.dragRiders.test.ts` says riders use the two POPPING variants the landing transition would run, because a swipe-back is a pop. The tests record only whether `element.animate` was called; they do not check keyframes or which variant was chosen.

That file asserts these eligibility contracts (not executed for this assessment):

- Registered parts without a swipe hook ride on both screens. A part with an authored `onSwipe` hook, or a part whose name is not registered, gets no automatic rider.
- A decorator without a swipe hook rides on both screens. With an authored `onSwipe` hook, neither side's decorator gets an automatic rider.
- A screen with no shared bar still drives its own parts and decorators. They do not wait for bar-part staging.
- The binding renders the active screen's shared bars beside its screen box, so their parts are found through the bar references from `getElements`. This holds even when an outer screen encloses the nested Router.
- A covered screen's part already staged in the part layer is collected through its home marker.
- If the scope is wrapped instead of being the container's direct child, parts inside that scope are not collected. The other screen's parts still ride.
- A decorator with a zero-duration clock gets no rider.
- If the binding reports no decorator for the current screen, the covered screen's decorator still rides.
- Later follow frames do not stage a second animation on a part that is already riding.
- Without `requestAnimationFrame`, riders arm without waiting for a frame.

## Declared destinations and landed pose

These contracts are asserted in `__tests__/createSwipeController.declaredSwipe.test.ts`, which stubs `element.animate` (not executed for this assessment):

- A swipe declared with only a `direction` is complete: the drag walks the transition's own pop motion. Adding `onStart` alone does not hand over the screens.
- `onMove` and `onEnd` without a named destination hand the screens to the transition. Naming `current` or `prev` keeps them with flemo even beside those hooks.
- `current` and `prev` replace the pop's destination for their side. An empty destination (`{}`) means that side does not move, and its screen is not staged.
- If the pop animates nothing, it lends no duration. Nothing is staged, even with a declared destination. Without a declared destination, hook writes to the screens pass through in that case, and the release still reaches a verdict.
- A destination may be a list of stops. An intermediate stop is placed at its `at` offset, or at 0 when it names none. The last stop is the landed pose. Bars riding that screen receive the same stops.
- A declared `threshold` replaces the default commit distance.
- On commit, both moved screens keep their landed pose as an inline transform and their animations are cancelled. Without the inline pose, cancelling would return each screen to its rest style until the stack rerenders.

## Release input and timing

A normal release adds its final pointer sample to the velocity window, allowing a stationary hold to reduce measured speed. Forced cancellation uses neutral input for the handler verdict but retains real offset for the return distance. Only movement below the 6 px tap slop makes settling instantaneous; forced cancellation alone is not a tap.

Release timing uses remaining distance, recent speed, the authored duration ceiling, and easing. A deliberate return flick requires negative axis velocity of at least 300 px/s. Hook-driven writes can reaim easing to match launch speed. Decorator release scaling borrows the screen ceiling and distance curve while retaining its authored easing; part hooks retain their own ceilings.

## Rider animation continuity

A drag stages one paused animation per rider and nothing else. A rider whose only transform is a two-pose slide on one axis is seeked to the time nearest the finger that puts it on a whole device pixel, so a slow parallax side is never held at a fractional offset. An unmeasurable rider, such as a screen waking from `display: none`, is seeked unaligned until measurable.

The release starts at the pose on screen and runs the rest of the path, on the rest of the authored cubic-bezier (`splitCubicBezier`), for the release duration. `riderSwipe` reads every rider's computed pose before changing any animation. A two-pose path then runs as an inline CSS transition: the pose is written inline under the swipe's writer, the drag animation is cancelled, style is flushed once for all riders, and each rider transitions to its end. A cancel clears those inline writes at landing; a commit leaves the landed pose for COMPLETED cleanup. Only the screens hold navigation back, so another rider can land after that cleanup; its landing writes nothing once its lease is gone.

A path with stops, or one that animates a custom property, stays a Web Animation, born running in the same task that cancels the drag. An unregistered custom property does not interpolate, and a transition would jump it at once where an animation flips it halfway. Nothing is written into the animation's clock after birth: WebKit does not keep a held animation on the compositor once its time, rate, or start is rewritten. A curve without handles, or a pose the host does not report, falls back to the whole path as a Web Animation born with a negative delay.

## Release ownership and cleanup

Whoever owns the screens owns the release. A hook-owned screen path supplies its verdict and landing. When flemo owns the screens, it computes the threshold or velocity verdict and clock, informs hooks, and ignores their returned verdict. Settle reporting is once-only and shares the chosen duration with screen scrubs, automatic riders, and the morph callback. Navigation waits for staged screens to land.

On commit, mark the outgoing scope and decorator to skip the subsequent pop animation, restore staged parts before `back()`, and release drag promotions under the swipe owner's token after navigation. Previous-side hook-written part landing values remain for engine COMPLETED cleanup.

On cancellation, restore inline leases, release riders and promotions, return staged parts, and reset drag status to IDLE.

## Gesture reports to the binding

The optional `onDragStart`, `onDragProgress`, and `onDragSettle` callbacks let the binding pass the drag to the morph runtime. These contracts are asserted in `__tests__/createSwipeController.dragHooks.test.ts` (not executed for this assessment):

- `onDragStart` fires once when the drag is confirmed, even if the transition's `onStart` hook returns `true` without calling the callback it was given.
- `onDragProgress` measures travel from the position that armed the drag, not from first contact. It ignores any number the transition's `onMove` returns. The span is the screen's width for a horizontal swipe and its height for a vertical one; the fallback is the matching viewport dimension.
- `onDragSettle(committed, seconds)` can report before the transition's `onEnd` hook resolves. The test for this uses a hook that announces its verdict through the supplied `onStart` callback, starts the current screen's settle through `animate`, and only then awaits.
- A hook that only returns `true` from `onEnd`, calling neither, still produces exactly one committed report with a nonnegative duration. The tests assert no ordering between that report and the hook's resolution.
- When a hook animates another element with a shorter duration before the current screen, the reported seconds exceed that shorter duration. The test comment explains that the report uses the screens' settle clock, so a shared element does not finish before the screen it is landing on.

## Evidence boundary

The source records device observations that iOS Low Power Mode limits main-thread following to 30 Hz even while untouched compositor animation can remain smoother. It also records unsuccessful pacing approaches and a rejected scroller-based structure. These are source-recorded experimental boundaries, not new device verification performed for this document.
