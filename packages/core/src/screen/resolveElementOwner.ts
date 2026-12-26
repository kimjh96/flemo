import type { NavigateStoreApi } from "@navigate/store";

export interface ElementOwnerInput {
  /** The Router of the enclosing screen. Both are absent outside every screen. */
  enclosingScreen: { navigateStore?: NavigateStoreApi; routerId?: string };
  /** Its id is null until the Router exposes it, which it does after hydration. */
  nearestRouter: { navigateStore: NavigateStoreApi; routerId: string | null };
}

export interface ElementOwner {
  navigateStore: NavigateStoreApi;
  routerId: string | undefined;
  insideScreen: boolean;
}

/**
 * The Router whose transition a part or a morph follows. The enclosing screen's
 * wins over the nearest one: in a nested Router's header the nearest is the inner
 * Router, while the element moves with the outer one's screen.
 */
export default function resolveElementOwner({
  enclosingScreen,
  nearestRouter
}: ElementOwnerInput): ElementOwner {
  return {
    navigateStore: enclosingScreen.navigateStore ?? nearestRouter.navigateStore,
    routerId: enclosingScreen.routerId ?? nearestRouter.routerId ?? undefined,
    insideScreen: !!enclosingScreen.navigateStore
  };
}
