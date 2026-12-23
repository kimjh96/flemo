// The self-pop guard balances flemo-initiated `history.back()` / `history.go()`
// calls against the `popstate` events they produce, so the popstate listener
// doesn't re-process a traversal the navigation queue already owns.
//
// `createSelfPopGuard` makes an instance-scoped guard. With multiple browser
// <Router>s on one page, a `go(-n)` by one Router fires every Router's popstate
// handler, so a single shared counter would mis-attribute the event. Each
// browser Router creates its OWN guard instance instead, injecting `mark` into
// its navigation controller and `consume` into its history sync.

import { TRANSITION_GATE_BACKSTOP_MS } from "@core/TaskManager";

export interface SelfPopGuard {
  // Mark that flemo itself is about to traverse the history (back / go).
  mark(): void;
  // Returns `true` once for each prior `mark`, balancing flemo-initiated
  // traversals against incoming popstate events. A genuine browser back/forward
  // press is the event that overflows the count.
  consume(): boolean;
  // Whether a marked traversal's popstate has not come yet. The browser can run
  // flemo's `history.back()` late, and until it does the address still reads
  // the entry flemo already left. A mark that never gets its popstate (a no-op
  // traversal) stops counting once it is older than the transition gate's
  // backstop, so it can never hold the history sync's convergence off for good.
  pending(): boolean;
}

// Without a clock (no `performance`, as on a server) no mark can be dated, so
// none is reported pending: the guard then waits on nothing, as before it knew.
const clock = (): number | null => (typeof performance !== "undefined" ? performance.now() : null);

export function createSelfPopGuard(): SelfPopGuard {
  let count = 0;
  let lastMarkAt: number | null = null;

  return {
    mark() {
      count += 1;
      lastMarkAt = clock();
    },
    consume() {
      if (count > 0) {
        count -= 1;
        return true;
      }
      return false;
    },
    pending() {
      const now = clock();
      if (count === 0 || now === null || lastMarkAt === null) return false;
      // The gate's backstop is borrowed, not a measured `history.back()` delay:
      // it is well above the hundreds of ms seen in flemo#579, and past it the
      // sync only does what it did before it could ask.
      return now - lastMarkAt < TRANSITION_GATE_BACKSTOP_MS;
    }
  };
}

// The default shared instance, kept for back-compat. A root <Router> with no
// sibling Routers, the step navigation, and tests use these module-level
// wrappers; a keyed multi-Router setup creates its own guards instead.
const defaultGuard = createSelfPopGuard();

/**
 * Marks that flemo itself is about to call `window.history.back()`. The
 * `popstate` it produces is then consumed by `consumeSelfInducedPop` so the
 * popstate listener doesn't re-process a pop the navigation queue is already handling.
 */
export function markSelfInducedPop() {
  defaultGuard.mark();
}

/**
 * Returns `true` once for each prior `markSelfInducedPop` call, balancing
 * flemo-initiated `history.back()` calls against incoming `popstate` events.
 * A genuine browser back/forward press is the event that overflows the count.
 */
export function consumeSelfInducedPop(): boolean {
  return defaultGuard.consume();
}

/**
 * Whether a `markSelfInducedPop` traversal's `popstate` has not come yet, within
 * the transition gate's backstop. The history sync's convergence pass waits
 * while it is, so the address of an entry flemo already left is not read as a
 * traversal it lost.
 */
export function selfInducedPopPending(): boolean {
  return defaultGuard.pending();
}
