# Outer Part holds

An outer Part is mounted outside every screen and shared bar, for example persistent chrome beside a `<Slot>` or in a portal. The transition's compiled keyframes still drive it, because the Part selector uses name, status, and active state with no structural term. The compiled hold rule reaches only descendants of a held element, so it cannot pause an outer Part. Without its own hold, the Part would run through the hold window and lead the parked screens.

The engine therefore stamps `data-flemo-anim-hold="true"` directly on outer Parts.

## Contracts

These contracts are asserted in `packages/core/src/core/engine/__tests__/createTransitionEngine.outerPartHold.test.ts` (not executed for this assessment):

- Only the active side stamps, so two screens cannot fight over one element.
- A Part inside a screen is not stamped. The descendant rule covers it, and removing a stamp later could fight the screen's own attribute.
- A Part inside a shared bar that carries the hold is not stamped.
- A Part marked for another Router is not stamped, even when it shares a DOM parent. Ownership follows `data-flemo-router`, not structure.
- The release pass removes the attribute. It must find a stamped Part even if that Part's own status has already advanced to `COMPLETED` in another commit.
- Disposing the pass without a release also removes the stamp. Otherwise, unmounting the moving screen would leave persistent chrome paused with nothing to release it.

## Test fixtures

In the binding, each screen sits in its own wrapper inside the Slot, so an outer Part is not reachable by walking up from the scope. Model it outside the Slot. A Part placed as a sibling of the scope models a shared bar instead, and would not cover this case.

## References

- [Binding lifecycle](../binding-lifecycle-and-dom-protocol/binding-lifecycle.md): the per-pass cleanup that removes stamps.
