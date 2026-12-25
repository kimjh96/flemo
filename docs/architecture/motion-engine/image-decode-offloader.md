# Image decode offloader

`packages/core/src/core/engine/imageDecodeOffloader.ts` replaces oversized images with copies that a worker has decoded and downscaled off the main thread. See [layered attributions](../../instructions/motion-jank-postmortem/layered-attributions.md) for why it exists.

The contracts below are asserted in `packages/core/src/core/engine/__tests__/imageDecodeOffloader.test.ts` (not executed for this assessment), except where a source comment or test title is named, or where the text says "per the source". The suite stubs the worker, object URLs, and Cache API in jsdom, so it does not establish real decode or paint behavior.

## What counts as oversized

`shouldOffloadImage` compares the source's pixel area with the box's device-pixel area multiplied by `OVERSIZE_AREA_RATIO`. A source exactly at the ratio is not oversized. A source or box with zero dimensions is never flagged.

Per the source, the ratio is 8. The scaled copy is twice the box's device-pixel width, and the box counts as at least 96 device pixels wide before doubling.

## Verdicts

A probe sends the source URL to the worker, which returns one of three verdicts for that URL:

- **Scaled**: a downscaled blob, shown through an object URL.
- **Skip**: the source is well-sized.
- **Unfetchable**: the worker reported an error, such as a CORS failure or HTTP 403. The tests call this source opaque.

Mounts of the same source share one probe and settle together.

Per the source, two limits follow from this design:

- Verdicts are keyed by URL, not by box. The first box probed decides the verdict and the scaled size for later mounts, even if they are larger or smaller.
- The worker encodes the scaled copy as JPEG at quality 0.85, so an oversized source with transparency loses its alpha channel.

## Insertion is the only intervention point

An image that painted before the offloader started is never hidden or re-pointed, even after its verdict arrives. A bare one is still probed, for the benefit of future mounts.

For a freshly inserted bare image (no `srcset` and not inside a `<picture>`):

| State at insertion | Outcome |
| --- | --- |
| Verdict unknown, still loading | Hidden, with `src` parked on a transparent pixel. Revealed when the verdict arrives. |
| Verdict unknown, already complete, oversized by its natural dimensions | Same hold and probe as a loading image. |
| Already complete, well-sized by its natural dimensions | Left exactly as authored, with no hold. Per the source, this applies whatever verdict is known. |
| Known scaled | Swapped to the scaled result before paint, with no new probe. |
| Known skip | Left as authored. Never held or probed again. |
| Known unfetchable, no transition running | Left as authored and visible. |
| Known unfetchable, during a transition | Hidden without changing `src`, then revealed when the transition window closes. |

The suite describes the unfetchable rows for complete images. Per the source, an image that is still loading is treated the same way, because it could finish from cache and paint during the motion.

"Complete" does not mean "painted". When a user re-enters a screen, its images can remount already loaded from cache but not yet painted. The offloader must still evaluate them, or the oversized originals paint inside the entering commit. Evaluating them does not mean holding them all: readable natural dimensions let well-sized images, such as cached icons, through untouched. The test for that case does not assert whether a probe is sent; per the source, none is.

While a bare image is held, or any image is swapped, `OFFLOADED_SRC_ATTR` keeps the authored source. A skip or unfetchable verdict restores the authored `src` and removes the attribute. Release also restores any inline `visibility` the consumer had set.

Per the source, an unfetchable image hidden for a transition also gets `OFFLOADED_SRC_ATTR`, although its `src` is unchanged. The attribute exempts it from the [arrival hold](lifecycle/transition.md#arrival-hold-rules), which would otherwise revert the hide.

The offloader ignores `data:` and `blob:` sources (only `data:` is exercised), images without a source, an element it has already handled, and an element that already carries `OFFLOADED_SRC_ATTR`. Per the source, the authored `src` must begin with `http:` or `https:`, so a relative URL is also ignored.

## Responsive images

For an image with `srcset` or inside a `<picture>`, the browser chooses the candidate, so the hold changes only `visibility` and leaves `src` alone. The decision uses the chosen candidate's dimensions at `load`, or at insertion if the image is already complete:

- **Well-sized**: revealed as authored, with no probe.
- **Oversized, scaled verdict already known**: swapped without waiting for another worker reply.
- **Oversized, scaled result in the persistent cache**: swapped with no probe.
- **Oversized, otherwise**: kept hidden through the probe, then swapped.
- **Load error**: revealed untouched, so consumer error fallbacks work.

A swap removes `srcset` from the image and from sibling `<source>` elements in a `<picture>`. Otherwise the candidate markup would override the scaled result. The image therefore no longer responds to later resizes.

## Transitions

- On Blink, a probe requested during a transition waits until the transition window closes. If a window opens while the worker is decoding, the worker is terminated and the job is queued again for rest. Per the source, queued probes then run in an idle callback, or after 400 ms where that API is missing. Other engines probe immediately and do not yield the worker; the suite does not assert this.
- A complete image with a known scaled verdict that is inserted during a transition is swapped at once but stays hidden until the window closes.
- Per the source, any held image released while the window is open stays hidden until it closes, whatever the verdict. This keeps the reveal's paint off the motion.
- An entering commit can insert a screen before the engine opens the window. An unfetchable image inside a screen whose status is already transitional is therefore hidden immediately. Per the source, the offloader then checks once per animation frame. If the window opens, it waits for the window to close. If the screen leaves its transitional status first, it reveals the image.
- Per the source, each of these deferred reveals is capped at 3000 ms (`OPAQUE_REVEAL_CAP_MS`), in case the window is never released.

## Framework re-renders

A framework can write the authored URL back over the offloader's `src`:

- On a swapped image, the scaled result is applied again. For one still hidden by a transition, `src` is correct when it is revealed.
- On a held image, the transparent pixel is parked again.
- A different URL belongs to the consumer. On a swapped image, the offloader gives up ownership and removes its attribute. On a held image, release does not overwrite the new URL.

Per the source, these corrections wait for rest while a transition window is open. Do not apply them during the transition: the arrival hold reverts attribute writes, and the two observers would trigger each other in an endless loop.

## Persistent cache

Scaled results are stored through the Cache API under the source URL, so a later session can settle a held image without the worker. If the Cache API throws, the offloader falls back to a worker probe. If a verdict settles an image while its cache read is still pending, the late read changes nothing.

Per the source, the cache is named `flemo-image-scale-v1`, and only scaled results are stored. Entries are not expired or revalidated by this module, so an image replaced at the same URL can keep showing its old scaled copy.

## Fallbacks

- Where the required worker and canvas APIs are missing, the offloader does nothing.
- If the worker cannot be created, for example under a content security policy, or a responsive image never loads, a safety timeout reveals the original. The tests observe the reveal after advancing 15,001 ms. The source comment says the timeout must comfortably exceed a slow origin's fetch, because an earlier 4 s timeout revealed originals while their probes were still running.
- Without `requestAnimationFrame`, the box is measured directly and the probe still runs.
- A box with no layout is still probed. The test titles say it uses the minimum target size.
- A missing `devicePixelRatio` does not prevent the probe. The test title says it is treated as 1.

## Disposal

Disposal reveals every held image as authored, reveals images still waiting for a transition window, and revokes scaled object URLs. Cache reads and measurement frames that arrive later do nothing.

`ensureImageDecodeOffloader` is described by its test title as sharing one reference-counted offloader across the document. The assertions show only that releasing several handles, or one handle twice, does not throw.

Per the source, every call to a returned release function lowers the shared count, including a repeated call to the same one. Call each exactly once: a second call can dispose the offloader while another Router still uses it.

See [release and transition](lifecycle/transition.md) for the transition window and [the DOM protocol](binding-lifecycle-and-dom-protocol/dom-protocol.md) for `OFFLOADED_SRC_ATTR`.
