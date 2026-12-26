import type { HistoryDriver } from "@history/historyDriver";

import { readStepParams } from "@navigate/createStepController";

import type { Path } from "path-to-regexp";

export interface OutsideScreenStepInput<P> {
  /** The enclosing screen's route. Empty for a step raised outside every screen. */
  routePath: Path;
  driver: Pick<HistoryDriver, "readState" | "subscribe">;
  onStep: (params: P | null) => void;
}

/** Only a screen has a route, so an empty one means a header or menu beside the stack. */
export const isOutsideScreen = (routePath: Path): boolean => !routePath;

/**
 * Reports the current step, then every later one, to a caller outside every
 * screen. A screen gets nothing: its params provider already holds the step, and
 * a second copy here would re-render it on every traversal.
 */
export function subscribeOutsideScreenStep<P>({
  routePath,
  driver,
  onStep
}: OutsideScreenStepInput<P>): () => void {
  if (!isOutsideScreen(routePath)) return () => {};

  onStep(readStepParams<P>(driver.readState()));

  return driver.subscribe((event) => onStep(readStepParams<P>(event.state)));
}
