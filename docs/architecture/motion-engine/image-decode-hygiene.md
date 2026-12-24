# Image decode hygiene

`stampAsyncImageDecode(scope)` in `packages/core/src/core/engine/imageDecodeHygiene.ts` sets `decoding="async"` on a transitional screen's images. This lets the browser present frames before a large image finishes decoding. The image may appear a frame or two late instead of freezing the motion.

This page describes the source. No test was run for this assessment.

## Rules

- It stamps every `<img>` under the scope that has no `decoding` attribute. If the scope is itself an image, such as a held arrival, it is stamped too.
- An authored `decoding` value, including `sync` or `auto`, is never overridden.
- The stamp stays after the transition. Do not add cleanup for it: async decoding also blocks later repaints less.
- It changes only how decoding is scheduled. Image loads start exactly as authored.

## Do not defer image loads

The source comment records that an earlier attempt to hold image loads during transitions was judged worse on devices, because images landed visibly late everywhere.

## Relationship to the offloader

The [image decode offloader](image-decode-offloader.md) reduces the pixels to decode, but it cannot rescale a source served without CORS headers. The stamp needs no access to the image data, so it also covers those sources.

See [release and transition](lifecycle/transition.md) for when the engine applies the stamp.
