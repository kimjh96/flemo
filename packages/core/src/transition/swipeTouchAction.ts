import type { ResolvedSwipe } from "@transition/resolveSwipeOptions";

/**
 * The `touch-action` of a screen that swipes in this direction: the browser
 * keeps the other axis for scrolling and leaves the swipe's own axis to flemo.
 */
export default function swipeTouchAction(
  direction: ResolvedSwipe["direction"] | undefined
): "pan-x" | "pan-y" | "auto" {
  if (direction === "x") return "pan-y";
  if (direction === "y") return "pan-x";
  return "auto";
}
