# Chrome covered by a moving Morph

The transition layer paints above the whole screen. A fixed header that overlays a moving Morph, such as a z-10 header over an artwork's top edge, is covered for the length of the transition. If the header has no transition of its own, it then appears all at once when the transition ends: scrim, back control, and title in one frame.

## Wait for the carrying transition

Wrap the header in one Part and set `after: "transition"` on its arrival variants (`pushOnEnter`, `replaceOnEnter`). The Part waits for whichever transition is carrying it, then plays its own `duration`. One Part serves every transition, including transitions a consumer writes later.

Do not keep a table of Parts per transition, each with that transition's length copied in as a literal delay. Copied lengths drift from their source. A transition with no row resolves to no Part, so the header appears at once.

## Zero-length transitions

Under `none` the transition has zero length, so the header is never covered. With `after: "transition"` it still fades in over its own duration (0.32s in the playground) instead of appearing at once. Accept this rather than adding a special case.

## On pop

The playground's `popOnEnter` variant hides the header early with its own short duration (0.16s), without `after`, so the page reads as taking itself apart.

Source: `apps/web/app/[lang]/playground/_transitions/detailChrome.ts` (playground observation).
