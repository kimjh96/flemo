import { expect, it } from "vitest";

import blocksActivation from "@screen/blocksActivation";

it("swallows clicks while a screen is entering, and lets them through on the way back and at rest", () => {
  expect(blocksActivation("PUSHING")).toBe(true);
  expect(blocksActivation("REPLACING")).toBe(true);
  expect(blocksActivation("POPPING")).toBe(false);
  expect(blocksActivation("COMPLETED")).toBe(false);
});
