import { describe, expect, it } from "vitest";

import {
  isNestedRouter,
  NESTED_ROUTER_REGION_STYLE,
  resolveRouterViewport
} from "@screen/screenViewport";

describe("screenViewport", () => {
  it("contains the screens of every Router below the root one", () => {
    const containedAt = (depth: number) => resolveRouterViewport(isNestedRouter(depth)).contained;

    expect([0, 1, 2].map(containedAt)).toEqual([false, true, true]);
  });

  it("clips a nested region and keeps its layers from painting over the page", () => {
    expect(NESTED_ROUTER_REGION_STYLE).toMatchObject({ overflow: "hidden", isolation: "isolate" });
  });
});
