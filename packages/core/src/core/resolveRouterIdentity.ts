import type { FlemoStores } from "@core/createRouterScope";

import type { History } from "@history/store";

/**
 * A nested Router's frame is merged into the same `history.state` object as the
 * root Router's, whose key is the binding's own id (`_R_0_` from React), and as
 * whatever the app keeps there, so the key needs a prefix neither of them writes.
 * It must not change: entries written before a reload are read back by this key.
 */
const NESTED_ROUTER_KEY_PREFIX = "_F_";

export interface RouterIdentityInput {
  nested: boolean;
  memory: boolean;
  /** The binding's hydration-stable id for this mount. */
  rootKey: string;
  /** The nearest bundle above: the parent Router's, or one hosted for this Router. */
  enclosingScope: FlemoStores | null;
  /** The entry of the screen this Router is rendered in. Its id is empty outside a screen. */
  enclosingEntry: Pick<History, "id" | "pendingIdentity">;
}

export interface RouterIdentity {
  /** The bundle this Router adopts instead of creating its own. */
  hostedScope: FlemoStores | null;
  /**
   * Absent for a hosted Router. The hosted bundle's driver was created without a
   * key, so frames written under one would be invisible to it.
   */
  routerKey: string | undefined;
  zoneEntryId: string | undefined;
  /** The key the scope outlives its Router under. See `persistKey` in createRouterScope. */
  persistKey: string | undefined;
}

/**
 * The key a Router's frames live under in `history.state`, so several browser
 * Routers on one page neither overwrite each other's frame nor handle each
 * other's popstate, and the entry its zone hangs from.
 *
 * A NESTED Router derives the key from its OWNING chain, the parent Router's key
 * plus the enclosing screen's entry id, because both are restored verbatim
 * across traversals: a remounted Router then reads the frames its previous
 * incarnation wrote. A per-mount id changes on every remount, which orphaned
 * those frames. After a rapid back across the boundary and forward again, the
 * reborn Router classified every traversal as foreign and the URL walked away
 * from the screen.
 *
 * The parent's half matters because entry ids are only unique WITHIN one Router.
 * Every stack's first entry is "root", so two nesting levels both resting on
 * their first entries would share one key, and the scope-persistence registry
 * would hand the inner Router the outer Router's stores.
 *
 * While the page hydrates, the enclosing screen still renders as "root" and is
 * renamed one commit later, in place. A Router's driver, scope and zone are
 * created once, before that, so they take the id the screen is about to have.
 * None of them reaches the markup, so the server's render still matches.
 *
 * The root Router keeps its per-mount id: remounting it is an app teardown, not
 * a traversal. For the same reason only a nested Router's scope persists, and
 * only on the browser history: leaving its zone destroys the Router while the
 * browser keeps the zone's entries, and Back into them has to resume the stack.
 * A memory stack has no entry anyone can come back through.
 *
 * Only a root Router can be hosted. The bundle above a nested one belongs to its
 * parent Router, and adopting it would merge the two stacks.
 */
export default function resolveRouterIdentity({
  nested,
  memory,
  rootKey,
  enclosingScope,
  enclosingEntry
}: RouterIdentityInput): RouterIdentity {
  if (!nested) {
    return {
      hostedScope: enclosingScope,
      routerKey: enclosingScope ? undefined : rootKey,
      zoneEntryId: undefined,
      persistKey: undefined
    };
  }
  const entryId = enclosingEntry.pendingIdentity?.id ?? enclosingEntry.id;
  const routerKey = entryId
    ? `${NESTED_ROUTER_KEY_PREFIX}${enclosingScope?.routerKey ?? ""}${entryId}_`
    : rootKey;
  return {
    hostedScope: null,
    routerKey,
    zoneEntryId: entryId || undefined,
    persistKey: memory ? undefined : routerKey
  };
}
