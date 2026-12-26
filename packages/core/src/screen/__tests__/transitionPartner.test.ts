import { describe, expect, it } from "vitest";

import { findTransitionPartnerId, participatesInTransition } from "@screen/transitionPartner";

const histories = [{ id: "home" }, { id: "list" }, { id: "detail" }];

describe("transition pair", () => {
  it("pairs the active top and the screen beneath it with each other", () => {
    expect(findTransitionPartnerId({ isActive: true, index: 2, histories })).toBe("list");
    expect(findTransitionPartnerId({ isActive: false, index: 2, histories })).toBe("detail");
  });

  it("gives the only screen of a stack no partner", () => {
    expect(findTransitionPartnerId({ isActive: true, index: 0, histories })).toBeUndefined();
  });

  it("keeps a screen deeper than the pair out of the transition", () => {
    expect(participatesInTransition({ isActive: false, zIndex: 1, index: 2 })).toBe(true);
    expect(participatesInTransition({ isActive: false, zIndex: 0, index: 2 })).toBe(false);
  });
});
