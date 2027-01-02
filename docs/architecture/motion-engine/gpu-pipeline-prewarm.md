# GPU pipeline prewarm

`ensureGpuPipelinePrewarm()` in `packages/core/src/core/engine/gpuPipelinePrewarm.ts` draws a small, nearly invisible scene once per page while the app is idle. Chrome's Graphite rasterizer compiles GPU pipelines on the first draw that needs them. Without the prewarm, a cold cache makes that compilation land inside the first transition.

This page describes the source. No test or trace was run for this assessment.

## Why the stall is easy to miss

The source comment says the pipeline cache belongs to a browser profile and binary version. The stall therefore returns after a Chrome update, on a fresh profile, or after a GPU-process restart, and happens once each time. By the time a performance recording is armed, the first transition has usually compiled the pipelines already. Use a cold profile to investigate it.

## When it runs

- It does nothing without a document body or `Element.prototype.animate`, or on an engine other than Blink.
- It is scheduled with `requestIdleCallback` and a 2000 ms timeout, or with a 1200 ms timer where that API is missing. The timeout is longer than a typical transition, so an early tap's motion can finish first.
- When the callback fires, it checks the document for any element with a transitional status. If one exists, it reschedules instead of running. This check is necessary because idle callbacks can fire between a transition's frames.
- A navigation that starts after the probe is attached does not cancel it. The compiles are queued at the first draw, so cancelling would retract nothing.

## Ownership and teardown

Any number of Routers can request the prewarm, but it runs once per page.

- Each call returns a disposer that takes effect once.
- Only the last owner leaving before the run cancels it. A later Router can then schedule it again.
- After the run starts, the host removes itself after `PREWARM_SPAN_MS` (450 ms). Disposers never shorten that span.

## The probe scene

The host is fixed, ignores pointer input, is hidden from assistive technology, and carries `GPU_PREWARM_ATTR`. Its opacity is 2%. Do not make it fully transparent: transparent content compiles nothing.

The scene must contain the kinds of drawing that real transitions use:

- A textured layer with text under a transform animation.
- A translucent layer under an opacity animation.
- A moving layer with an image in a circular clip, a soft shadow, a gradient, a hairline border, and CJK text.

The third layer was added on 2026-08-18, after a cold-profile trace still showed 120 to 150 ms raster tasks inside the first transition. A solid probe does not exercise the needed pipeline variants.

If the canvas or animation calls throw, the remaining static layers are still drawn.

## Related

- [Engine modules](modules/engine.md) lists the neighboring modules.
- [Layered attributions](../../instructions/motion-jank-postmortem/layered-attributions.md) places this stall among the other causes of jank.
