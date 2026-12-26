# Layer riders

A rider is an element that moves with a screen but sits beside its scope: a riding shared bar or a `<Layer>` overlay. The compiled rules, the engine, and the swipe gesture must treat both the same way. They differ in how they are found. A bar stays inside its screen container, while an overlay can be portalled into an ancestor screen's host.

`packages/core/src/core/engine/layerRiders.ts` provides `collectLayerRiders` and `isRider`. The contracts below are asserted in `packages/core/src/core/engine/__tests__/layerRiders.test.ts` (not executed for this assessment). See [the DOM protocol](dom-protocol.md) for the attributes.

## Collecting overlays

`collectLayerRiders(container)` returns overlay boxes only, not bars:

- If the container has its own layer host, it returns that host and nothing else. Moving both a host and the slots inside it would apply the movement twice and send the overlay twice as far as its screen.
- Otherwise, it reads the screen ID from the container's scope and returns every slot in the document whose `LAYER_OWNER_ATTR` names that ID and whose `ROUTER_ATTR` equals the scope's. The ID alone is not enough: it is unique only within a Router, and every Router's first screen is `root`.
- It returns an empty list if there is no container, no scope in the container, or an empty screen ID, as an older binding would render.

The host and scope lookups examine only the container's direct children. A screen that hosts a nested Router contains that Router's screens, so a descendant query could return a nested screen's host and move the wrong box.

## Classifying an element

`isRider(element)` returns:

| Element | Result |
| --- | --- |
| Shared bar with `BAR_RIDING_ATTR` set to `"true"` | Rider |
| Shared bar with `BAR_RIDING_ATTR` set to `"false"` | Not a rider |
| Layer host or layer slot | Always a rider; there is no flag to check |
| Anything else, including a screen, `null`, or `undefined` | Not a rider |

A bar rides only when the partner screen has no matching bar. An overlay belongs to exactly one screen and always leaves with it.

See [binding lifecycle](binding-lifecycle.md) for how the engine combines these riders with the binding's bars.
