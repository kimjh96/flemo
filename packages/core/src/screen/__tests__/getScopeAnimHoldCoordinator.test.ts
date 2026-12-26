import { describe, expect, it } from "vitest";

import createNavigateStore from "@navigate/store";

import getScopeAnimHoldCoordinator, { animHoldGroupKey } from "@screen/getScopeAnimHoldCoordinator";

describe("getScopeAnimHoldCoordinator", () => {
  it("gives both screens of a Router one coordinator, and another Router its own", () => {
    const scope = createNavigateStore();

    expect(getScopeAnimHoldCoordinator(scope)).toBe(getScopeAnimHoldCoordinator(scope));
    expect(getScopeAnimHoldCoordinator(createNavigateStore())).not.toBe(
      getScopeAnimHoldCoordinator(scope)
    );
  });
});

describe("animHoldGroupKey", () => {
  it("keeps two pops that share a hold key in separate groups", () => {
    expect(animHoldGroupKey("pop", "task-1")).not.toBe(animHoldGroupKey("pop", "task-2"));
    expect(animHoldGroupKey("pop", null)).toBe(animHoldGroupKey("pop", null));
  });
});
