import isServer from "@utils/isServer";

import type { HistoryDriver } from "./historyDriver";

export interface ResolveInitialLocationInput {
  /** Defaults to the root path. */
  initPath: string | undefined;
  nested: boolean;
  memory: boolean;
  // Null for a memory Router.
  browserDriver: HistoryDriver | null;
}

export interface InitialLocation {
  pathname: string;
  // With its leading "?", or empty.
  search: string;
}

// The location a Router seeds its first frame from.
//
// Only a root browser Router reads the live browser location. A nested Router
// (browser or memory) and a memory root seed from initPath: a nested browser
// rides the host's current entry rather than reflecting the host's URL.
export default function resolveInitialLocation({
  initPath,
  nested,
  memory,
  browserDriver
}: ResolveInitialLocationInput): InitialLocation {
  const readsWindowLocation = !nested && !memory && !isServer();
  // initPath may carry a query (a deep-linked step, e.g. /playground/1?code=x).
  // Split it so the route matches on the clean pathname while its params still
  // resolve from the search. A no-query initPath is unchanged.
  const location =
    readsWindowLocation && browserDriver ? browserDriver.readPathname() : initPath || "/";
  const queryIndex = location.indexOf("?");
  const pathname = (queryIndex >= 0 ? location.slice(0, queryIndex) : location) || "/";
  const embeddedSearch = queryIndex >= 0 ? location.slice(queryIndex) : "";
  return { pathname, search: readsWindowLocation ? window.location.search : embeddedSearch };
}
