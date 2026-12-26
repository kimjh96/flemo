import type { SwipeController } from "@core/engine/createSwipeController";

/**
 * Keep native scrolling off a screen while a swipe controls it. Returns the
 * cleanup.
 */
export default function guardSwipeTouch(
  scope: HTMLElement,
  controller: Pick<SwipeController, "shouldPreventTouch" | "abandon">
): () => void {
  const handleTouchMove = (event: TouchEvent) => {
    if (controller.shouldPreventTouch()) event.preventDefault();
  };

  // Not passive: a passive listener cannot prevent the scroll.
  scope.addEventListener("touchmove", handleTouchMove, { passive: false });

  return () => {
    scope.removeEventListener("touchmove", handleTouchMove);
    // The screen is going away under whatever gesture is running: an unmount,
    // or a freeze, which detaches this listener while the controller survives
    // to be attached again later still armed. An armed controller prevents
    // every touchmove, so leaving one behind hands the revived screen a dead
    // scroll that only the vanished pointer could have cleared.
    controller.abandon();
  };
}
