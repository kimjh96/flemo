import getMatchedPathPattern from "@utils/getMatchedPathPattern";
import matchesPathname from "@utils/matchesPathname";

import type { Path } from "path-to-regexp";

export interface RouteMatch {
  /** Position in the declared list, so a binding can find its own route element. */
  index: number;
  /** The one pattern that matched, for a route that declares several. */
  routePath: Path;
}

/**
 * The declared route a history entry mounts. The first declaration wins.
 *
 * Null when nothing matches. The history sync keeps such entries out, but a
 * corrupted or foreign one must leave its screen unrendered rather than take
 * the whole stack down.
 */
export default function matchRoute(
  declaredPaths: (Path | Path[])[],
  pathname: string
): RouteMatch | null {
  const index = declaredPaths.map((path) => matchesPathname(path, pathname)).indexOf(true);
  if (index === -1) return null;
  return { index, routePath: getMatchedPathPattern(declaredPaths[index], pathname) };
}
