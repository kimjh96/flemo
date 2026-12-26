import isOpaqueColor from "@utils/isOpaqueColor";

import type { ScreenSurface } from "@screen/store";

/**
 * Whether a screen's scope would hide what is parked beneath it.
 *
 * Read from the COMPUTED style so CSS variables and theme values resolve.
 * Measure again on every status change, or a theme switched between two
 * navigations leaves a stale answer.
 */
export default function measureScreenSurface(scope: HTMLElement): ScreenSurface {
  return { opaqueBackground: isOpaqueColor(getComputedStyle(scope).backgroundColor) };
}
