import { describe, expect, it } from "vitest";

import createNavigateStore from "@navigate/store";

import resolveElementOwner from "@screen/resolveElementOwner";

const outer = { navigateStore: createNavigateStore(), routerId: "outer" };
const inner = { navigateStore: createNavigateStore(), routerId: "inner" };

describe("resolveElementOwner", () => {
  it("follows the enclosing screen's Router over a nearer one", () => {
    const owner = resolveElementOwner({ enclosingScreen: outer, nearestRouter: inner });

    expect(owner.navigateStore).toBe(outer.navigateStore);
    expect(owner).toMatchObject({ routerId: "outer", insideScreen: true });
  });

  it("follows the nearest Router outside every screen", () => {
    const owner = resolveElementOwner({ enclosingScreen: {}, nearestRouter: inner });

    expect(owner.navigateStore).toBe(inner.navigateStore);
    expect(owner).toMatchObject({ routerId: "inner", insideScreen: false });
  });
});
