import { describe, expect, it } from "vitest";

import currentPathname from "@history/currentPathname";

const entry = (pathname: string) => ({
  id: pathname,
  pathname,
  params: {},
  transitionName: "none" as const
});

describe("currentPathname", () => {
  it("answers with a pop's destination while the closing screen is still the index", () => {
    const popping = { histories: [entry("/"), entry("/docs")], index: 1, pendingIndex: 0 };

    expect(currentPathname(popping)).toBe("/");
  });

  it("falls back to / when there is no active entry", () => {
    expect(currentPathname({ histories: [], pendingIndex: -1 })).toBe("/");
  });
});
