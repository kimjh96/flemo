# Holds and release

## Hold state and parking

Compute `holdKey = animHoldKey(...)` during render. Use render-phase `setAnimRelease` so hold and status attributes land in one commit, including for Activity-unfrozen screens. Reset the imperative-release and park-head refs when the hold key changes. `releasedKeyRef` preserves an imperatively released hold during interleaved renders, even before React state reconciles.

Core's `resolveAnimHold` selects `holdAttr`: `true / park / park-under / park-over`. Park variants require the partner screen's registered opaque surface. An inactive participant uses `park`; an active PUSHING or REPLACING participant selects `park-over` or `park-under` through the live platform profile. `park-under` sinks the outer container to `zIndex - 1`; its ordinary stack position is `zIndex + 1`.

Remember park-head eligibility for the current hold key when core's `parkSurvivesRelease` accepts the hold (`park` or `park-over`). Keep `data-flemo-park-head` through release while that key remains current. Do not grant it for `park-under`: restoring the container's stack position removes that variant's concealment.

## Release coordination and settling

Release through the per-scope `AnimHoldCoordinator`, a pop-pair barrier stored in a module WeakMap keyed by the navigate store. Append the current transition task ID to the group key when present so consecutive tasks do not share a release group.

Apply `decodeWait` to wake-from-freeze holds. The mount initializer uses the current freeze state because no preceding commit exists.

Core's `resolveContentSettle` returns the render-settle options, and the binding only passes them to the coordinator. The gate follows the live profile's `renderSettleGate` decision. When enabled, it applies to the active side of PUSHING and both sides of POPPING. REPLACING receives no content-settle options. The binding does not establish the profile's platform defaults.

- `firstWaitMs: 120`, `capMs: 700`, and `renderSettleOnly: true`.
- `graceMs: 60` only while mounting into a transition; otherwise `0`. The binding tracks this: a render with no hold marks the screen as having rested.
- `minNodes: 30` for the active side and `1` for the inactive returning side.

## Release and reconciliation

Core's `releaseAnimHold` owns the order. The binding calls it from the coordinator's release callback with the element refs, the transition read from the latest ref, the container's ordinary z-index, and three callbacks: `markReleased` records the released key, `reconcile` updates state only if its key still matches the released hold, and `commitSync` is `flushSync`.

If the live profile enables `atomicReleaseFlip` for the transition, core writes `data-flemo-anim-hold="false"` on the connected scope, shared bars, and decorator that already carry the attribute, restores the container's z-index, and calls `markReleased`. The overlay host is not part of this direct write.

If the direct write occurred, `deferReleaseCommit` is enabled, and rAF exists, core calls `reconcile` in the next rAF. Otherwise it commits through `commitSync` in the same task. Not every release path flushes synchronously: on the deferred path, the released key keeps a commit in between from restoring a paused attribute.
