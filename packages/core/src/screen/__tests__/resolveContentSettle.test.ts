import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import resolveContentSettle from "@screen/resolveContentSettle";

// WebKit exposes no userAgentData; touch points are what separate it from the desktop.
const useWebKit = ({ touch }: { touch: boolean }) =>
  vi.stubGlobal("navigator", { maxTouchPoints: touch ? 5 : 0, platform: "", userAgent: "" });

beforeEach(() => useWebKit({ touch: true }));
afterEach(() => vi.unstubAllGlobals());

describe("resolveContentSettle", () => {
  it("waits for any commit on a pop's returning screen, but only a mount-sized one on the active side", () => {
    const returning = resolveContentSettle({ isActive: false, status: "POPPING", mounting: false });
    const leaving = resolveContentSettle({ isActive: true, status: "POPPING", mounting: false });
    expect(returning?.minNodes).toBe(1);
    expect(leaving?.minNodes).toBeGreaterThan(1);
  });

  it("gives mount effects their grace only on a screen that is mounting", () => {
    const pushed = resolveContentSettle({ isActive: true, status: "PUSHING", mounting: true });
    const popped = resolveContentSettle({ isActive: true, status: "POPPING", mounting: false });
    expect(pushed?.graceMs).toBeGreaterThan(0);
    expect(popped?.graceMs).toBe(0);
  });

  it("leaves a push's covered screen and a replace ungated", () => {
    expect(
      resolveContentSettle({ isActive: false, status: "PUSHING", mounting: false })
    ).toBeUndefined();
    expect(
      resolveContentSettle({ isActive: true, status: "REPLACING", mounting: true })
    ).toBeUndefined();
  });

  it("does not gate a platform whose profile leaves the gate off", () => {
    useWebKit({ touch: false });
    expect(
      resolveContentSettle({ isActive: true, status: "PUSHING", mounting: true })
    ).toBeUndefined();
  });
});
