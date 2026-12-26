import type { HistoryDriver } from "@history/historyDriver";

import { appendParamsQuery } from "@navigate/createStepController";
import { isOutsideScreen } from "@navigate/outsideScreenStep";

import buildRoutePath from "@utils/buildRoutePath";

import type { Path } from "path-to-regexp";

export interface StepPathnameInput {
  /** The enclosing screen's route. Empty for a step raised outside every screen. */
  routePath: Path;
  driver: Pick<HistoryDriver, "readPathname">;
  params: object;
}

/**
 * The URL a step shows. A screen's step compiles its own route, so the params the
 * route names change the path. A header or menu outside every screen has no route
 * to compile, so its params go on the current path as a query.
 */
export default function buildStepPathname({
  routePath,
  driver,
  params
}: StepPathnameInput): string {
  return isOutsideScreen(routePath)
    ? appendParamsQuery(driver.readPathname(), params)
    : buildRoutePath(routePath, params as Record<string, unknown>).pathname;
}
