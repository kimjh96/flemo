# Overlay host and decorator placement

Core's `resolveLayerHost` lets only screens without an inherited layer host render a host. Nested screens reuse the outermost host while publishing their own `LayerOwner` value. Host state, rather than a ref alone, makes target availability trigger rendering.

The host is an absolute, full-size sibling of the animated scope with `OVERLAY_LEVEL` and `pointerEvents: none`. It carries the screen's transition, status, active, and hold attributes, with no explicit containment or promotion.

Each owner value supplies stack position, paint-hidden state, transition name, status, active state, hold value, screen ID, whether the screen renders the host, and `registerSlot`. `registerSlot` is the `register` of core's `createLayerSlotRegistry`. `Layer` passes it as its slot's ref, and the function it returns is that ref's cleanup, which removes only that slot. `hasLayerSlot` stays true until the last slot leaves, so closing one of several overlays keeps the decorator above the others.

Core's `resolveDecoratorPlacement` decides where the decorator is drawn. It renders locally without a registered slot, or through a portal at core's `layerDimLevel(zIndex)`, directly above the owner's own overlays (`layerSlotLevel`), with a registered slot and available host. These branches are exclusive, preventing simultaneous dims. If a slot registers before a host is available, neither branch renders. Both branches use the same decorator ref and hold attribute.

Switching branches replaces the decorator element, and a CSS animation starts from zero on a new element. The registry therefore owns the decorator ref too, through `attachDecorator`. When the first slot arrives or the last one leaves, it reads the clocks of the current decorator, and the element that mounts in the same task takes them over. Clocks that nothing took by the end of the task are dropped, so a later transition never starts from an old one. The rule is in `packages/core/src/screen/createLayerSlotRegistry.ts` and tested in `packages/core/src/screen/__tests__/layerHost.test.ts`. `packages/react/src/screen/ScreenDecorator/ScreenDecorator.tsx` puts the ref straight on its element, so the registry sees each mount and unmount and nothing per render.

The engine receives the live outer `screenContainer` so core can discover layer riders. It resolves the Router's part layer through `resolvePartLayer(stores.navigate)`; the swipe controller resolves the same part layer. The binding does not hold a direct ref to every escaped overlay.
