import type { HistoryDriver } from "@history/historyDriver";
import seedRouterEntry, { type SeedRouterEntryInput } from "@history/seedRouterEntry";
import type { HistoryStoreApi } from "@history/store";

export interface StampRouterEntryInput extends Omit<SeedRouterEntryInput, "driver" | "rootParams"> {
  /** Null for a memory Router, which has no browser entry to stamp. */
  driver: HistoryDriver | null;
  history: HistoryStoreApi;
}

/**
 * Stamps a mounted Router's identity onto its browser entry (see
 * seedRouterEntry), with the params of the first screen in its stack.
 */
export default function stampRouterEntry({
  driver,
  history,
  ...entry
}: StampRouterEntryInput): void {
  if (!driver) return;
  seedRouterEntry({
    ...entry,
    driver,
    rootParams: history.getState().histories[0]?.params ?? {}
  });
}
