import createBrowserHistoryDriver, { type HistoryDriver } from "@history/historyDriver";

/** "browser" drives `window.history`; "memory" keeps a stack of its own. */
export type RouterHistoryMode = "browser" | "memory";

export interface RouterDriverInput {
  memory: boolean;
  routerKey: string | undefined;
  /** Replaces the browser driver, so an app can own its whole URL surface. */
  createDriver?: (routerKey?: string) => HistoryDriver;
}

// A Router that names no mode is a browser one, nested or not.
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
