import { createStore, type StoreApi } from "zustand/vanilla";

import type { TransitionName } from "@transition/typing";

export interface TransitionStore {
  defaultTransitionName: TransitionName;
  setDefaultTransitionName: (defaultTransitionName: TransitionName) => void;
}

export const DEFAULT_TRANSITION_NAME: TransitionName = "cupertino";

export type TransitionStoreApi = StoreApi<TransitionStore>;

// Request-scoped (see history/store.ts), created per Router mount, seeded with its
// defaultTransitionName. The compiled-transition registries (transitionMap/decoratorMap) stay
// global: they're name-keyed, idempotent, and not request state.
export default function createTransitionStore(
  defaultTransitionName: TransitionName = DEFAULT_TRANSITION_NAME
): TransitionStoreApi {
  return createStore<TransitionStore>((set) => ({
    defaultTransitionName,
    // A binding publishes its default on every commit, and a new state object
    // notifies every subscriber even when the name in it is the same.
    setDefaultTransitionName: (defaultTransitionName) =>
      set((state) =>
        state.defaultTransitionName === defaultTransitionName ? state : { defaultTransitionName }
      )
  }));
}
