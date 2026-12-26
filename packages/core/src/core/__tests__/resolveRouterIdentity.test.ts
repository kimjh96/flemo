import { describe, expect, it } from "vitest";

import type { FlemoStores } from "@core/createRouterScope";
import resolveRouterIdentity from "@core/resolveRouterIdentity";

import type { RouterIdentityInput } from "@core/resolveRouterIdentity";

const scopeWithKey = (routerKey: string | undefined) => ({ routerKey }) as FlemoStores;

const identify = (over: Partial<RouterIdentityInput>) =>
  resolveRouterIdentity({
    nested: true,
    memory: false,
    rootKey: "mount-1",
    enclosingScope: scopeWithKey("outer"),
    enclosingEntry: { id: "entry" },
    ...over
  });

describe("resolveRouterIdentity", () => {
  it("gives a remounted nested Router the key its previous mount wrote frames under", () => {
    expect(identify({ rootKey: "mount-2" })).toEqual(identify({ rootKey: "mount-1" }));
  });

  it("separates two nesting levels that both rest on their first entry", () => {
    const enclosingEntry = { id: "root" };
    const middle = identify({ enclosingScope: scopeWithKey(undefined), enclosingEntry });
    const inner = identify({ enclosingScope: scopeWithKey(middle.routerKey), enclosingEntry });

    expect(inner.routerKey).not.toBe(middle.routerKey);
  });

  it("uses the id a hydrating screen is about to have", () => {
    const pendingIdentity = { id: "entry" } as NonNullable<
      RouterIdentityInput["enclosingEntry"]["pendingIdentity"]
    >;

    expect(identify({ enclosingEntry: { id: "root", pendingIdentity } })).toEqual(
      identify({ enclosingEntry: { id: "entry" } })
    );
  });

  it("keeps the per-mount key for a root Router and for one outside every screen", () => {
    const perMount = { routerKey: "mount-1", zoneEntryId: undefined };

    expect(identify({ nested: false, enclosingScope: null })).toMatchObject(perMount);
    expect(identify({ enclosingEntry: { id: "" } })).toMatchObject(perMount);
  });

  it("lets only a nested browser Router's scope outlive it, under its own key", () => {
    const nested = identify({});

    expect(nested.persistKey).toBe(nested.routerKey);
    expect(identify({ memory: true }).persistKey).toBeUndefined();
    expect(identify({ nested: false, enclosingScope: null }).persistKey).toBeUndefined();
  });

  it("has a root Router adopt the bundle hosted above it, without a key", () => {
    const enclosingScope = scopeWithKey(undefined);

    expect(identify({ nested: false, enclosingScope })).toEqual({
      hostedScope: enclosingScope,
      routerKey: undefined,
      zoneEntryId: undefined,
      persistKey: undefined
    });
  });

  it("never has a nested Router adopt its parent's bundle", () => {
    expect(identify({}).hostedScope).toBeNull();
  });
});
