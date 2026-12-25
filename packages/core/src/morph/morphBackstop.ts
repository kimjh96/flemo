// THE LANDING'S SAFETY NET.
//
// A morph lands on its travel's own `animationend`. The net covers the travels
// that never get one (a screen frozen mid-air, a rule dropped from the sheet, a
// tab backgrounded before the compositor reports back), because a morph that
// never lands leaves the element in the layer, outside the tree its consumer
// wrote.
//
// A PASSED DEADLINE IS NOT A LOST TRAVEL.
//
// The deadline counts wall time from the staging, and the travel does not: it
// waits paused under the birth hold, and it starts late when the renderer is
// busy. After a stall longer than the deadline the overdue timer runs first and
// used to set the element down with most of its travel ahead of it, still
// paused at zero (flemo#589). So the net asks the animation, and waits out the
// time it has left.
//
// It waits again only for a travel that has MOVED since it last asked. One that
// has not is frozen, whether it reports `paused` or a `running` clock nothing
// advances, and it lands. A travel only has so far to go, so the waiting ends.

// How long past the travel's end its `animationend` may still arrive.
const LANDING_MARGIN_MS = 250;

interface TravelClock {
  atMs: number;
  leftMs: number;
}

/** Where the travel stands, or null when there is nothing left to wait for. */
const readTravel = (element: HTMLElement, name: string): TravelClock | null => {
  if (typeof element.getAnimations !== "function") return null;
  const animation = element
    .getAnimations()
    .find((candidate) => (candidate as { animationName?: string }).animationName === name);
  if (animation?.playState !== "running" && animation?.playState !== "paused") return null;
  const timing = animation.effect?.getComputedTiming();
  const atMs = timing?.localTime;
  const endMs = timing?.endTime;
  if (typeof atMs !== "number" || typeof endMs !== "number") return null;
  // A swipe's release plays the travel at the speed the finger left it.
  const leftMs = (endMs - atMs) / animation.playbackRate;
  return leftMs > 0 ? { atMs, leftMs } : null;
};

export interface MorphBackstop {
  /** Set the net for a travel due to end in this many seconds. */
  arm: (seconds: number) => void;
  /** Put the net away. */
  clear: () => void;
}

export const createMorphBackstop = (
  element: HTMLElement,
  /** The name of the animation whose end is the landing. */
  travelName: string,
  land: () => void
): MorphBackstop => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let seenAtMs = -Infinity;

  const wait = (ms: number) => {
    timer = setTimeout(onDue, ms + LANDING_MARGIN_MS);
  };
  const onDue = () => {
    const travel = readTravel(element, travelName);
    if (travel && travel.atMs > seenAtMs) {
      seenAtMs = travel.atMs;
      wait(travel.leftMs);
      return;
    }
    land();
  };

  const clear = () => clearTimeout(timer);
  return {
    arm: (seconds) => {
      clear();
      seenAtMs = -Infinity;
      wait(seconds * 1000);
    },
    clear
  };
};
