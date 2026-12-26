import { beginRiderSwipe, type RiderMotion, type RiderSwipe } from "@core/engine/riderSwipe";

/**
 * The riders a drag is moving, staged again when one of them was replaced.
 *
 * The old staging is cancelled first. It also holds the riders that were NOT
 * replaced, and those outlive the drag: an animation nobody scrubs or settles
 * any more would keep them at the drag's pose for good.
 */
export default function keepRidersStaged(
  swipe: RiderSwipe | null,
  collect: () => readonly RiderMotion[]
): RiderSwipe | null {
  if (swipe && !swipe.stale) return swipe;
  swipe?.cancel();
  return beginRiderSwipe(collect());
}
