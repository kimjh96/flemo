import type { HistoryStore } from "@history/store";

/**
 * The pathname the nearest Router is on, for UI that lives outside its screens.
 *
 * Read from the DESTINATION: `index` stays on the closing screen until a pop
 * finishes, so a tab bar reading it would highlight the old tab for the whole
 * transition, while a push highlights the new one at once.
 */
export default function currentPathname({
  histories,
  pendingIndex
}: Pick<HistoryStore, "histories" | "pendingIndex">): string {
  return histories[pendingIndex]?.pathname ?? "/";
}
