import { currentPathname } from "@flemo/core";

import useHistoryStore from "@stores/useHistoryStore";

/**
 * The current pathname of the nearest Router, for a header, tab bar or other fixed UI rendered
 * OUTSIDE a `Screen` that needs the active route.
 *
 * It reports the navigation's DESTINATION, so a pop reads the path it is
 * returning to from the first frame rather than lagging until the transition
 * finishes, matching what a push already did.
 */
export default function usePathname(): string {
  return useHistoryStore(currentPathname);
}
