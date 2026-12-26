# Holds and release

## Hold state and parking

Compute `holdKey = animHoldKey(...)` during render and pass it to core's `createScreenHold`, one instance per screen. Its `render` answers whether the screen is held, the hold attribute, the park head and whether the screen is still mounting. The binding keeps only the `AnimRelease` state: when `render` returns a different `release` object, set it during the render so hold and status attributes land in one commit, including for Activity-unfrozen screens.

Call `render` in the render itself, never in an effect: a frozen screen's effects are disconnected, so an effect would miss the frozen render that the decode wait depends on. When the hold key changes, the hold forgets the imperative release and the park head. A key passed to `markReleased` keeps that hold released during interleaved renders, even before React state reconciles.

Core's `resolveAnimHold` selects `holdAttr`: `true / park / park-under / park-over`. Park variants require the partner screen's registered surface to be opaque; the binding hands that surface over as `partnerSurface`, and one not measured yet counts as see-through. An inactive participant uses `park`; an active PUSHING or REPLACING participant selects `park-over` or `park-under` through the live platform profile. `park-under` sinks the outer container through core's `heldScreenLevel`; its ordinary level is `screenLevel`.

The hold remembers park-head eligibility for the current hold key when `parkSurvivesRelease` accepts the attribute (`park` or `park-over`). Keep `data-flemo-park-head` through release while that key remains current. Do not grant it for `park-under`: restoring the container's stack position removes that variant's concealment.

## Release coordination and settling

Release through the per-scope `AnimHoldCoordinator`, a pop-pair barrier stored in a module WeakMap keyed by the navigate store. Append the current transition task ID to the group key when present so consecutive tasks do not share a release group.

Read `decodeWait` from the hold's `needsDecodeWait`, which is true only for wake-from-freeze holds. A screen that mounts already holding uses its first render's freeze state because no preceding commit exists.

Core's `resolveContentSettle` returns the render-settle options, and the binding only passes them to the coordinator. The gate follows the live profile's `renderSettleGate` decision. When enabled, it applies to the active side of PUSHING and both sides of POPPING. REPLACING receives no content-settle options. The binding does not establish the profile's platform defaults.

- `firstWaitMs: 120`, `capMs: 700`, and `renderSettleOnly: true`.
- `graceMs: 60` only while mounting into a transition; otherwise `0`. The hold tracks this: a render with no hold marks the screen as having rested.
- `minNodes: 30` for the active side and `1` for the inactive returning side.

## Release and reconciliation

Core's `releaseAnimHold` owns the order. The binding calls it from the coordinator's release callback with the element refs, the transition read from the latest ref, the container's ordinary z-index, and three callbacks: `markReleased` is the hold's own, `reconcile` updates state through `completeAnimRelease`, which ignores a key that no longer matches the hold, and `commitSync` is `flushSync`.

If the live profile enables `atomicReleaseFlip` for the transition, core writes `data-flemo-anim-hold="false"` on the connected scope, shared bars, and decorator that already carry the attribute, restores the container's z-index, and calls `markReleased`. The overlay host is not part of this direct write.

If the direct write occurred, `deferReleaseCommit` is enabled, and rAF exists, core calls `reconcile` in the next rAF. Otherwise it commits through `commitSync` in the same task. Not every release path flushes synchronously: on the deferred path, the released key keeps a commit in between from restoring a paused attribute.
