import type { NavigateStoreApi } from "@navigate/store";

import { createAnimHoldCoordinator, type AnimHoldCoordinator } from "@screen/animStartAnchor";

// One anim-hold coordinator per Router scope, keyed by the scope's navigate
// store instance. The navigate store is created once per scope, is stable for
// the scope's lifetime, and is distinct per scope: a nested Router gets its own,
// so two scopes popping at the same time can never share a pair-release group.
// A module-level WeakMap keeps the coordinator OUT of the public FlemoStores
// bundle: it is created the first time a screen in a scope needs it and
// collected with the store when the scope goes away. See
// createAnimHoldCoordinator for why a pop releases as a pair.
const coordinators = new WeakMap<NavigateStoreApi, AnimHoldCoordinator>();

export default function getScopeAnimHoldCoordinator(
  navigateStore: NavigateStoreApi
): AnimHoldCoordinator {
  let coordinator = coordinators.get(navigateStore);
  if (!coordinator) {
    coordinator = createAnimHoldCoordinator();
    coordinators.set(navigateStore, coordinator);
  }
  return coordinator;
}

/**
 * The release group a held screen joins: its `animHoldKey` plus the navigation.
 *
 * Two pops in a row can share a hold key, and without the task id the second
 * pop's screens would join the first one's group and start on its clock. Both
 * screens of a pair read the same id, because the navigation controller sets the
 * status and the task id in one synchronous block.
 */
export function animHoldGroupKey(holdKey: string, transitionTaskId: string | null): string {
  return transitionTaskId === null ? holdKey : `${holdKey}#${transitionTaskId}`;
}
