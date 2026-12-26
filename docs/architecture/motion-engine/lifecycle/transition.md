# Release and transition

When `animHoldReleased` becomes true, the engine effect reruns and starts the compiled animation.

From the first transitional commit, rather than release, the engine arms cold-side protection for the push/replace entrant or returning pop screen:

- `arrivalHold`: a `MutationObserver` hides mid-transition swaps and additions with `[data-flemo-held-arrival] { display: none !important }`, then reflects them in one rest commit. Early arming is necessary because a release-frame commit can age the compiled clock. See [arrival hold rules](#arrival-hold-rules) for what is held and what is exempt.
- `invisibleAnimationHold`: pauses invisible consumer animations, including culled skeleton shimmer subtrees whose first composite can stall presentation. See [invisible animation hold](invisible-animation-hold.md) for its contracts.
- `responseHold`: patches `window.fetch` to park mid-transition response resolutions for every method except streams, then releases them as one rest batch. Its backstop is the full choreography span plus 1500 ms.
- `beginTransitionWindow`: exposes a global latch so out-of-engine systems, including the image-decode offloader, defer reveals until rest. See [transition window](transition-window.md) for the latch and [image decode offloader](../image-decode-offloader.md) for its contracts.

`stampAsyncImageDecode` runs for every active or passive participant before any early-return branch. `holdParticipantLayers` pins compiled `will-change` and `contain` promotions inline for the transition and stamps governed landing easing where the [landing governor](landing-governor.md) engages.

Compiled Blink transitions also start a lazy, session-persistent no-op rAF frame-pacing keepalive and the display-interval probe: Chrome on macOS ProMotion presents unevenly when the main thread is idle.

See [participant collection](participant-collection.md) for which elements and animations belong to a transition.

See [native stall anchor](native-stall-anchor.md) for the clock corrections available to animations presented from the main thread.

## Arrival hold rules

`createArrivalHold(scope)` in `packages/core/src/core/engine/arrivalHold.ts` observes the scope's subtree and returns its release function. Without `MutationObserver`, it does nothing. These rules describe the source; no test was run for this assessment. See [participants and spans](participants-and-spans.md#arrival-hold) for which screen is held and when it lands.

### What is held

| Mutation | Treatment |
| --- | --- |
| Element added | Marked with `data-flemo-held-arrival`, which hides it until release. |
| Element or text node removed as part of a swap | Put back in its spot until release. |
| Removal that is not part of a swap | Reflects live. |
| Node moved, such as a reordered list item | Reflects live. |
| Text or attribute write on an existing node | Reverted before paint, then the latest value is replayed at release. |
| Text node added | Not held. Only elements can carry the marker. |

A removal is part of a swap in either of these cases:

- A nonexempt element was added under the same parent in the same observer delivery.
- The parent already contains a held arrival. React can remove a fallback in a later commit than the one that inserted its content.

Other removals, such as a closing overlay, reflect live because putting them back would paint ghost UI over the moving screen. Nothing is put back if the parent has itself left the document.

A held arrival that is removed before release was never visible. It loses its marker and is not put back.

The DOM reports a move as a removal and an addition of the same node. The hold treats a node as moved, not as a departure or an arrival, when it was visible and is added again in the same delivery, or is still in the document when the delivery is processed. A move alone does not make another removal part of a swap. The new order shows during the transition because React inserts relative to the nodes it knows: keeping the old order in the DOM would make its next insertion land in the wrong place.

- A held arrival that moves stays held.
- A node that moves out of a held arrival is held, because it was never visible.
- A departure that was put back and is then taken by the app is no longer tracked, so release leaves it where the app put it.

`packages/core/src/core/engine/__tests__/arrivalHold.test.ts` covers these rules.

### Reverting in-place writes

For each text node or attribute, the hold tracks the value on screen and the latest value the consumer wrote. All records for one key in a delivery produce one decision, because the hold's own reverts also reach the observer and must not be mistaken for consumer writes. A write that leaves the value unchanged is not tracked.

Reverting changes what the consumer's next write works on. A `style` property write edits the declarations already present, and removing something that is already absent queues no mutation record. The hold therefore intercepts both on the frozen element: it shadows `removeAttribute`, and once `style` is frozen it swaps the prototype of the element's style object until release. Writing through either puts the consumer's own latest value back first, so the write lands on it. Putting the value back queues a record, and the observer reverts the outcome before paint.

The consumer's own mutation observers receive that record too. The hold therefore puts nothing back for a read, or for a `style` write that would change neither the value on screen nor the latest value. Doing so inside a consumer's `style` observer would call the observer again without end and freeze the page ([#599](https://github.com/kimjh96/flemo/issues/599)). A `style` read returns the consumer's latest value without touching the DOM, while `getAttribute("style")` and measurements report what is on screen.

This covers React, which writes through `element.style` and removes attributes through `removeAttribute`. The style object stays the browser's own, so a reference cached before the freeze is covered too. These bypass it and work on the value on screen: a method borrowed from the prototype (`CSSStyleDeclaration.prototype.setProperty.call(element.style, name, value)`), `attributeStyleMap`, and removals through `toggleAttribute` or a reflected property such as `button.disabled`. Listing the declarations (`length`, indexes, iteration) also reports what is on screen.

### What is exempt

These exemptions cover arrivals and in-place writes only:

- Parts, morphs, morph slots, and images owned by the [image decode offloader](../image-decode-offloader.md), including anything inside them. flemo's runtime writes to these. Holding a morph as it comes home would hide it at the moment it lands.
- Anything inside an arrival that is already held.

They do not cover departures: removed nodes are not checked against this list. A Part or morph that is removed as part of a swap is put back until release like any other node.

These exemptions cover in-place writes only:

- Attribute writes on the scope element, and text writes on text nodes directly under it.
- Any attribute whose name starts with `data-flemo`.
- The `style` attribute of an element carrying the image-hold marker. The image hold owns that channel. Replaying it at rest once restored `display: none` after the image hold had ended and left images blank.

### Release order

Release performs these steps synchronously:

1. Process the records not delivered yet, then stop observing.
2. Remove the departures that were put back.
3. Stamp async decoding on images in each held arrival, then remove its marker.
4. Replay the latest text and attribute values on nodes that are still connected. An attribute whose latest value is absent is removed. An attribute that is still given back to the consumer is left as it is. The shadowed `removeAttribute` is removed and the style object's prototype is restored on every element.
