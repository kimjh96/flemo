import { describe, expect, it } from "vitest";

import { isNestedRouter, resolveRouterViewport } from "@screen/screenViewport";

describe("screenViewport", () => {
  it("contains the screens of every Router below the root one", () => {
    const containedAt = (depth: number) => resolveRouterViewport(isNestedRouter(depth)).contained;

    expect([0, 1, 2].map(containedAt)).toEqual([false, true, true]);
  });
});
