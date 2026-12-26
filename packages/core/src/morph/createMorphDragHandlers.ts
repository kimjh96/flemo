import type { NavigateStoreApi } from "@navigate/store";

import { beginMorphSwipe, type MorphSwipe } from "@morph/morphSwipe";

import type { SwipeControllerConfig } from "@core/engine/createSwipeController";

export type MorphDragHandlers = Required<
  Pick<SwipeControllerConfig, "onDragStart" | "onDragProgress" | "onDragSettle">
>;

/**
 * THE SHARED ELEMENT FOLLOWS THE FINGER.
 *
 * A morph cannot be driven from a transition's swipe hooks the way a screen or
 * a <Part> is: the element belongs to a transition the runtime stages, not to
 * the author. So the gesture is handed to the morph runtime here, once, and
 * every transition that declares a swipe gets an interactive morph without
 * authoring one. Spread the result into the swipe controller's config.
 *
 * A drag that pairs nothing costs nothing: the handle reports itself inactive
 * and every call after that is a no-op.
 */
export default function createMorphDragHandlers(store: NavigateStoreApi): MorphDragHandlers {
  // Alive only between a drag's start and its release.
  let morphSwipe: MorphSwipe | null = null;

  return {
    onDragStart: () => {
      // A HANDLE STILL HERE IS AN ORPHANED GESTURE.
      //
      // `onDragSettle` clears it, so one left at the start of a new drag means
      // the last drag's settle never ran: its screen was torn down mid-gesture,
      // the OS took the pointer, capture was lost. Its morph transitions are
      // still staged, held at zero with their backstops suspended (see
      // beginMorphSwipe), so nothing will ever land them: they sit in the
      // transition layer wearing their role, and every pop after reads them as
      // a partner already in the air and pairs against the corpse instead of
      // the grid. No camera, the text blinking, until reload. Device-reported
      // on the poster grid, tab-flipping between cards. Cancelling the orphan
      // lands its transitions home before the new gesture stages.
      morphSwipe?.settle(false, 0);
      morphSwipe = beginMorphSwipe(store, "POPPING");
    },
    onDragProgress: (progress) => {
      morphSwipe?.scrub(progress);
    },
    onDragSettle: (committed, seconds) => {
      morphSwipe?.settle(committed, seconds);
      morphSwipe = null;
    }
  };
}
