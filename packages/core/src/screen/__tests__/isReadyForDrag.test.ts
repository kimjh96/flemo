import { describe, expect, it } from "vitest";

import cupertino from "@transition/cupertino";
import none from "@transition/none";

import isReadyForDrag, { type DragReadinessInput } from "@screen/isReadyForDrag";

const resting: DragReadinessInput = {
  isRoot: false,
  isActive: true,
  status: "COMPLETED",
  dragStatus: "IDLE",
  transition: cupertino,
  viewportScrollHeight: 0
};

describe("isReadyForDrag", () => {
  it("lets the resting top screen of a swipe transition start a drag", () => {
    expect(isReadyForDrag(resting)).toBe(true);
  });

  it.each<[string, Partial<DragReadinessInput>]>([
    ["the root has nothing to go back to", { isRoot: true }],
    ["a covered screen is not the one being dragged", { isActive: false }],
    ["another transition is still running", { status: "PUSHING" }],
    ["another drag is still settling", { dragStatus: "PENDING" }],
    ["the transition declares no swipe", { transition: none }],
    ["the keyboard has taken part of the viewport", { viewportScrollHeight: 10 }]
  ])("refuses when %s", (_reason, change) => {
    expect(isReadyForDrag({ ...resting, ...change })).toBe(false);
  });
});
