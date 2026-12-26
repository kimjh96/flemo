# Gesture and morph lifetime

The stable controller reads current transition and screen state through `swipeEnvRef`. Readiness requires a non-root active screen, COMPLETED navigation, IDLE drag status, resolved swipe options, and viewport scroll height below 10.

Pointer handlers forward native events, including lost pointer capture. The binding attaches core's `guardSwipeTouch` in an effect. Its non-passive touchmove listener prevents default only when the controller requests it, and its cleanup removes the listener and calls `abandon`, including when Activity disconnects effects.

A committed swipe calls the owning Router's `stores.driver.back()`, preserving the selected Router backend without directly calling browser history.

The binding spreads core's `createMorphDragHandlers(stores.navigate)` into the controller's config. At drag start it settles any retained morph handle with `(false, 0)` before calling `beginMorphSwipe(store, "POPPING")`. Progress calls `scrub`; settlement forwards the commit verdict and duration, then drops the handle. These callbacks establish integration and orphan-handle recovery at the next start, not independent proof of the imported controller's teardown behavior.

Resolve transitions quietly during render and again in an effect for diagnostics. Resolve swipe options through `resolveSwipeOptions`, supporting the resolver's accepted authoring forms rather than reading only a legacy direction field.
