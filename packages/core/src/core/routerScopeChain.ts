import matchesPathname from "@utils/matchesPathname";

import type { FlemoStores } from "./createRouterScope";

import type { Path } from "path-to-regexp";

// One node of the Router SCOPE CHAIN: the store bundle of a <Router>, plus a
// link to the Router that encloses it. StoreContext alone only ever exposes the
// NEAREST bundle, so a nested Router's `useNavigate` could never reach the one
// above it — the chain is what makes `router: "parent" | "root" | "<name>"`
// resolvable without any DOM or global registry.
//
// Nodes are MUTATED in place by their owning Router (identity is stable for the
// Router's whole lifetime) so that a re-render never invalidates the context
// value: nothing in the tree needs to re-render because a route list changed,
// and consumers read the node at CALL time, never at render time.
export interface RouterScopeNode {
  // The `name` prop of the owning <Router>, when it declared one. The identity
  // navigation targets a Router by; independent of the internal `routerKey`
  // used to namespace `history.state` (see Router.tsx).
  name?: string;
  // The owning Router's request-scoped bundle — the stores, driver and
  // self-pop guard a navigation must be run against.
  stores: FlemoStores;
  // The route patterns this Router declares (its <Route path>s, flattened).
  // Used to answer "does this Router own that path?" for `nearest-owner` and
  // the missing-route diagnostic.
  routePaths: Path[];
  // When true, a navigation to a path this Router does not declare throws in
  // development instead of warning (see Router's `strictRoutes` prop).
  strictRoutes: boolean;
  // The enclosing <Router>'s node, or null at the top of the chain.
  parent: RouterScopeNode | null;
  // Nesting depth (0 = top of the chain), for diagnostics.
  depth: number;
}

// Nearest first, because a lookup by name or by owned path must stop at the
// closest Router that answers it.
export const ancestry = (node: RouterScopeNode): RouterScopeNode[] => {
  const chain: RouterScopeNode[] = [];
  for (let current: RouterScopeNode | null = node; current; current = current.parent) {
    chain.push(current);
  }
  return chain;
};

// Whether a Router declares the route being navigated to. Pattern equality
// first (the common case: the caller passes the very string the <Route> was
// declared with), then a match of the compiled pathname against the Router's
// whole pattern set. A Router with NO declared patterns (a bare StoreContext
// host, a test bundle) is treated as owning everything: the check exists to
// catch a wrong Router, never to block a setup it cannot see into.
export function ownsRoute(node: RouterScopeNode, path: string, pathname?: string): boolean {
  if (node.routePaths.length === 0) return true;
  if (node.routePaths.some((declared) => declared === path)) return true;
  return pathname ? matchesPathname(node.routePaths, pathname) : false;
}

// Human-readable rendering of the chain, for the dev diagnostics: an unnamed
// Router still needs to be countable in the message.
export function describeAncestry(from: RouterScopeNode): string {
  return ancestry(from)
    .map((node, position) => {
      const where = position === 0 ? "current" : `${position} level(s) up`;
      return node.name ? `"${node.name}" (${where})` : `<unnamed> (${where})`;
    })
    .join(", ");
}

// The nearest ancestor that already uses `node`'s name. Two Routers sharing a
// name in ONE chain make `router: "<name>"` ambiguous (resolution silently
// takes the nearer one), so the binding reports it in development.
export function findDuplicateNamedAncestor(node: RouterScopeNode): RouterScopeNode | null {
  if (!node.name) return null;
  for (let current = node.parent; current; current = current.parent) {
    if (current.name === node.name) return current;
  }
  return null;
}
