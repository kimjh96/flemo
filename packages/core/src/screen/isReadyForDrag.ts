import type { NavigateStatus } from "@navigate/store";

import { resolveSwipeOptions } from "@transition/resolveSwipeOptions";
import type { Transition } from "@transition/typing";

export interface DragReadinessInput {
  isRoot: boolean;
  isActive: boolean;
  status: NavigateStatus;
  dragStatus: "IDLE" | "PENDING";
  transition: Transition;
  viewportScrollHeight: number;
}

// CSS px of viewport scroll height past which a swipe is refused, because the
// on-screen keyboard is then taking part of the viewport. The value dates from
// the first keyboard guard (8343c031) and has no recorded measurement behind it.
export const SWIPE_SCROLL_LIMIT_PX = 10;

// Whether a drag may START on this screen: only the resting top of a stack that
// has a screen to go back to, on a transition that declares a swipe.
export default function isReadyForDrag(input: DragReadinessInput): boolean {
  return (
    !input.isRoot &&
    input.isActive &&
    input.status === "COMPLETED" &&
    input.dragStatus === "IDLE" &&
    !!resolveSwipeOptions(input.transition) &&
    input.viewportScrollHeight < SWIPE_SCROLL_LIMIT_PX
  );
}
