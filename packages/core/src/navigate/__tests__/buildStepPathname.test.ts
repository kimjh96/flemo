import { describe, expect, it } from "vitest";

import buildStepPathname from "@navigate/buildStepPathname";

const driver = { readPathname: () => "/current" };

describe("buildStepPathname", () => {
  it("compiles the screen's own route, not the current path", () => {
    expect(
      buildStepPathname({ routePath: "/posts/:id", driver, params: { id: "7", tab: "likes" } })
    ).toBe("/posts/7?tab=likes");
  });

  it("puts the params on the current path when no screen encloses the step", () => {
    expect(buildStepPathname({ routePath: "", driver, params: { open: "menu" } })).toBe(
      "/current?open=menu"
    );
  });
});
