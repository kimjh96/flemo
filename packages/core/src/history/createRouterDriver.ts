import createBrowserHistoryDriver, { type HistoryDriver } from "@history/historyDriver";

/** "browser" drives `window.history`; "memory" keeps a stack of its own. */
export type RouterHistoryMode = "browser" | "memory";

export interface RouterDriverInput {
  memory: boolean;
  routerKey: string | undefined;
  /** Replaces the browser driver, so an app can own its whole URL surface. */
  createDriver?: (routerKey?: string) => HistoryDriver;
}

// Memory has to be asked for, by a nested Router too: a screen kept out of the
// URL is lost on a reload and cannot be linked to.
export const usesMemoryHistory = (mode: RouterHistoryMode | undefined): boolean =>
  mode === "memory";

/**
 * The browser driver a Router reads its first location through, or null for a
 * memory Router. That one gets its driver from createRouterScope, which knows
 * the root frame the driver has to start with.
 */
export default function createRouterDriver({
  memory,
  routerKey,
  createDriver
}: RouterDriverInput): HistoryDriver | null {
  if (memory) return null;
  return (createDriver ?? createBrowserHistoryDriver)(routerKey);
}
