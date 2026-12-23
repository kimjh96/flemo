import { useState, type PropsWithChildren } from "react";

import {
  consumeSelfInducedPop,
  createBrowserHistoryDriver,
  createHistoryStore,
  createNavigateStore,
  createTransitionStore,
  markSelfInducedPop,
  selfInducedPopPending
} from "@flemo/core";

import createScreenStore from "@screen/store";

import StoreContext, { type FlemoStores } from "@stores/StoreContext";

// Hosts the request-scoped store bundle ABOVE a <Router>, so siblings rendered outside the Router
// (a devtools/inspector panel beside the screen frame, a navigation card driving it) can read
// and drive the same stores. The Router, when it finds this scope as an ancestor, adopts and
// seeds this bundle instead of creating its own private one. Without it, the Router owns its
// stores privately and only its descendants (the screens) can reach them.
function RouterScopeProvider({ children }: PropsWithChildren) {
  const [stores] = useState<FlemoStores>(() => ({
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
  }));

  return <StoreContext.Provider value={stores}>{children}</StoreContext.Provider>;
}

export default RouterScopeProvider;
