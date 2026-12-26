import { describe, expect, it } from "vitest";

import matchRoute from "@utils/matchRoute";

describe("matchRoute", () => {
  it("takes the first declaration that matches, not the most specific one", () => {
    expect(matchRoute(["/", "/posts/:id", "/posts/new"], "/posts/new")).toEqual({
      index: 1,
      routePath: "/posts/:id"
    });
  });

  it("names the one pattern that matched, so its params can be read", () => {
    expect(matchRoute([["/a", "/b/:id"]], "/b/1")).toEqual({ index: 0, routePath: "/b/:id" });
  });

  it("answers null for a foreign entry instead of throwing", () => {
    expect(matchRoute(["/", "/a"], "/elsewhere")).toBeNull();
  });
});
