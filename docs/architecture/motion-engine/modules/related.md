# Related modules outside `engine/`

| Module | Responsibility |
| --- | --- |
| `screen/animStartAnchor.ts` | `animHoldKey`, `scheduleAnimHoldRelease`, decode readiness, render-settle gating, and `createAnimHoldCoordinator`. |
| `screen/transitionPartner.ts` | Which screens take part in a transition, and which screen is the other side of the pair. |
| `screen/resolveAnimHold.ts` | Which form a hold takes (`true`, `park`, `park-under`, `park-over`) and whether its park pose may continue into the head. |
| `screen/releaseAnimHold.ts` | The order one screen's hold is released in: the direct DOM write, the container's z-index, and when the binding commits its state. |
| `screen/resolveContentSettle.ts` | When the render-settle gate applies to a screen, and its waits and thresholds. |
| `screen/isReadyForDrag.ts` | Whether a screen may start a swipe, and the viewport scroll limit shared with the swipe controller. |
| `screen/blocksActivation.ts` | Whether a click on a moving screen is swallowed. |
| `screen/pendingNetwork.ts` | Running request accounting that distinguishes loading from completed work without consumer declarations. |
| `transition/gestureScrub.ts` | Stages, scrubs, and settles paused gesture-driven animations for screens, bars, dim, and parts. |
| `transition/variantMotion.ts` | `resolveVariantMotion`: the single source for variant `{from, to, via, duration, delay, ease}` values. |
| `transition/resolveSwipeOptions.ts` | Resolves a transition's declared swipe and fills defaults so downstream code does not resolve them again. |
| `transition/animateInline.ts` | Inline leases and imperative swipe writes. |
| `transition/compileTransitionStyles.ts` | Keyframe compilation, promotion scoping, hold and arrival rules, and LPM `-lpm` flat-head keyframes using `LPM_HEAD_MS` 180/100/80 behind `:root[data-flemo-lpm]`. Uses only `translate3d`: 2D transforms pixel-snap-stutter on Blink. Timing must remain literal because `calc(var())` animation timing demotes WebKit fades to the main thread. |
| `transition/enteringInitialStyle.ts` | Inline `from` pose for the entering screen's first styled frame, subject to the PR #259 lease invariant. |
