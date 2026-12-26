import type { FlemoStores } from "@core/createRouterScope";

import createBrowserHistoryDriver from "@history/historyDriver";
import createHistoryStore from "@history/store";

import {
  consumeSelfInducedPop,
  markSelfInducedPop,
  selfInducedPopPending
} from "@navigate/selfPopGuard";
import createNavigateStore from "@navigate/store";

import createTransitionStore from "@transition/store";

import createScreenStore from "@screen/store";

/**
 * A store bundle created ABOVE its Router, so UI beside the Router (an inspector
 * panel, a navigation card) reads and drives the same stores. The Router adopts
 * and seeds it (see `hostedScope` in createRouterScope); until then its history
 * is empty.
 */
export default function createHostedScope(): FlemoStores {
  return {
    history: createHistoryStore(),
    navigate: createNavigateStore(),
    transition: createTransitionStore(),
    screen: createScreenStore(),
    driver: createBrowserHistoryDriver(),
    // A hosted bundle exists to be driven from OUTSIDE the Router, which only a
    // browser history can address; `history="memory"` opts out of hosting.
    memory: false,
    markSelfInduced: markSelfInducedPop,
    consume: consumeSelfInducedPop,
    // The same default guard's third face: without it the history sync cannot tell
    // that this Router's own step back is still in flight, and would show the
    // popped screen again.
    selfInducedPending: selfInducedPopPending,
    life: { alive: true }
  };
}
