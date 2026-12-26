# Chrome, surfaces, and bar measurement

ScreenMotion wires status/system bars, shared top/bottom bars, the decorator, and the surface registry (`registerScreenSurface`). Core's `measureScreenSurface` reads surface opacity from computed styles; the binding measures again on each status flip.

Shared-bar spacing follows this pre-paint ordering contract:

1. The ref callback measures first and passes the height to core's `commitSharedBarHeight`, which writes the spacer, then the binding's measurement, then the store.
2. The registration layout effect publishes identity and height in one store notification.
3. `observeBarHeight` makes an idempotent initial report and tracks dynamic resizes.

A matching partner's registered height seeds the destination spacer during render, before its own bar measures (`reservedBarHeight`). Re-registering the same ID preserves cached height; changing ID discards it.
