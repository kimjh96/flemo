import { describe, expect, it } from "vitest";

import computeScreenFreeze, {
  computeScreenFreezeMode,
  type ScreenFreezeInput
} from "@screen/computeScreenFreeze";

const base: ScreenFreezeInput = {
  isActive: false,
  isPrev: false,
  zIndex: 0,
  index: 1,
  status: "COMPLETED",
  dragStatus: "IDLE",
  replaceTransitionStatus: "IDLE"
};

describe("computeScreenFreeze", () => {
  it("freezes an inactive screen once its transition has settled", () => {
    expect(computeScreenFreeze({ ...base, isActive: false, status: "COMPLETED" })).toBe(true);
  });

  it("does not freeze while a drag is in progress", () => {
    expect(computeScreenFreeze({ ...base, isActive: false, dragStatus: "PENDING" })).toBe(false);
  });

  it("always freezes a deep prev screen (index - 2 > zIndex)", () => {
    // isPrev, index 4, zIndex 1 → index-2 (2) > zIndex (1) → frozen regardless of replace status
    expect(
      computeScreenFreeze({
        ...base,
        isActive: true,
        isPrev: true,
        index: 4,
        zIndex: 1,
        replaceTransitionStatus: "PENDING"
      })
    ).toBe(true);
  });
});

describe("computeScreenFreezeMode", () => {
  const base = {
    isActive: false,
    isPrev: false,
    zIndex: 3,
    index: 4,
    status: "COMPLETED" as const,
    dragStatus: "IDLE" as const,
    replaceTransitionStatus: "IDLE" as const
  };

  it("the just-covered prev at rest is DEFERRED (its freeze races the settling eye)", () => {
    expect(computeScreenFreezeMode(base)).toBe("deferred");
  });

  it("a deep screen is IMMEDIATE regardless of transition status", () => {
    expect(computeScreenFreezeMode({ ...base, isPrev: true, zIndex: 2, status: "PUSHING" })).toBe(
      "immediate"
    );
    expect(computeScreenFreezeMode({ ...base, isPrev: true, zIndex: 0, status: "PUSHING" })).toBe(
      "immediate"
    );
  });

  it("a participant is LIVE: the active screen, a transitioning prev, the replace guard", () => {
    expect(computeScreenFreezeMode({ ...base, isActive: true })).toBe("live");
    expect(computeScreenFreezeMode({ ...base, status: "PUSHING" })).toBe("live");
    expect(
      computeScreenFreezeMode({
        ...base,
        isPrev: true,
        zIndex: 2,
        replaceTransitionStatus: "PENDING",
        status: "REPLACING"
      })
    ).toBe("live");
  });
});
