import { describe, expect, it } from "vitest";

import resolveRouterIdentity from "@core/resolveRouterIdentity";

const nested = (
  rootKey: string,
  parentRouterKey: string | undefined,
  enclosingEntry: Parameters<typeof resolveRouterIdentity>[0]["enclosingEntry"]
) => resolveRouterIdentity({ nested: true, rootKey, parentRouterKey, enclosingEntry });

describe("resolveRouterIdentity", () => {
  it("gives a remounted nested Router the key its previous mount wrote frames under", () => {
    expect(nested("mount-1", "outer", { id: "entry" })).toEqual(
      nested("mount-2", "outer", { id: "entry" })
    );
  });

  it("separates two nesting levels that both rest on their first entry", () => {
    const middle = nested("m", undefined, { id: "root" });
    const inner = nested("i", middle.routerKey, { id: "root" });

    expect(inner.routerKey).not.toBe(middle.routerKey);
  });

  it("uses the id a hydrating screen is about to have", () => {
    const pendingIdentity = { id: "entry" } as NonNullable<
      Parameters<typeof resolveRouterIdentity>[0]["enclosingEntry"]["pendingIdentity"]
    >;

    expect(nested("m", "outer", { id: "root", pendingIdentity })).toEqual(
      nested("m", "outer", { id: "entry" })
    );
  });

  it("keeps the per-mount key for a root Router and for one outside every screen", () => {
    const perMount = { routerKey: "mount-1", zoneEntryId: undefined };

    expect(
      resolveRouterIdentity({
        nested: false,
        rootKey: "mount-1",
        parentRouterKey: undefined,
        enclosingEntry: { id: "entry" }
      })
    ).toEqual(perMount);
    expect(nested("mount-1", "outer", { id: "" })).toEqual(perMount);
  });
});
