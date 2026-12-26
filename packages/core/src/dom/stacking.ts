import { ANIM_HOLD, type AnimHoldValue } from "@dom/attributes";

// THE STACKING CONTRACT INSIDE ONE SCREEN.
//
// A screen container is a stacking context of its own (`isolation: isolate`),
// so everything below is ordered against its siblings and against nothing
// else. This table is about what a single screen puts INSIDE that box.
//
// Almost none of it carries a number, and that is deliberate. The scope is in
// flow; the shared bars and the dim are positioned siblings that come after it
// in the tree, so paint order already puts them over the screen's content
// without anyone bidding. Numbering them looks tidier and is a regression: a
// consumer's own positioned content, and flemo's own nested screen containers,
// live INSIDE the scope and leak their z-indexes into this same context, so
// raising the bars to 1 silently demotes everything that used to outrank them
// at `auto`. Measured in a consumer app: a bottom sheet that covered the tab
// bar on the previous release stopped covering it, because the nested screen
// container holding the sheet also sits at 1 and lost the tie on tree order.
//
// The one thing that does carry a number is the <Layer> host, because it has a
// real bid to win: it must outrank everything inside the scope it escaped —
// the nested screens included, whose containers number themselves by stack
// position and climb as the stack grows.

/** The scope, the bars and the dim: ordered by render order, not by number. */
export const UNNUMBERED_LEVEL = "auto";

/**
 * The `<Layer>` host.
 *
 * Above any screen container this context can contain. A screen container is
 * its stack position plus one, so the ceiling is a stack depth — this clears a
 * depth no navigation stack reaches, and cannot leak past the container that
 * isolates it.
 */
export const OVERLAY_LEVEL = 100000;

/**
 * The order as one readable list, so a test asserts the relation rather than
 * restating the numbers and drifting from them.
 */
export const SCREEN_STACKING_ORDER = [
  { role: "content", level: UNNUMBERED_LEVEL },
  { role: "chrome", level: UNNUMBERED_LEVEL },
  { role: "decorator", level: UNNUMBERED_LEVEL },
  { role: "overlay", level: OVERLAY_LEVEL }
] as const;

// THE NUMBERS SCREENS TAKE AMONG EACH OTHER.
//
// Sibling screens carry their own stack position rather than leaning on DOM
// order, because `isolation` on the container hands the ordering of anything
// that escapes a screen to its number. Without one, a consumer's `z-index: 1`
// beat every sibling container at `auto` and painted over the screen that
// covered it.

/**
 * A screen container's level, from its position in the stack. Offset by one so
 * the bottom screen still sits above an unpositioned ancestor background.
 */
export const screenLevel = (stackPosition: number): number => stackPosition + 1;

/**
 * A screen container's level while its transition is held.
 *
 * During park-under the ENTERING screen must sink BENEATH the previous screen
 * while its destination tiles rasterize, and that decision belongs to the outer
 * container: a z-index on the inner scope only reorders within the box and
 * leaks the park (a full-screen flash of the next screen). One below the
 * previous screen's own number does it.
 */
export const heldScreenLevel = (stackPosition: number, hold: AnimHoldValue): number =>
  hold === ANIM_HOLD.PARK_UNDER ? stackPosition - 1 : screenLevel(stackPosition);

/**
 * An escaped overlay's level inside the `<Layer>` host.
 *
 * From the OWNER's stack position, so two screens' overlays order the way their
 * screens do. Doubled so each owner's dim can sit on the odd level right above
 * its own overlays, and still below the next screen's.
 */
export const layerSlotLevel = (stackPosition: number): number => stackPosition * 2;

/** The dim that follows an owner's overlays out: directly above them. */
export const layerDimLevel = (stackPosition: number): number => layerSlotLevel(stackPosition) + 1;
