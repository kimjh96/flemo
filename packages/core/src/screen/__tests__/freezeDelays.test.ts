import { afterEach, describe, expect, it, vi } from "vitest";

import { resolveFreezeRestDelay } from "../freezeDelays";

const CHROMIUM = { userAgentData: { brands: [{ brand: "Chromium" }] } };

// Only a desktop Blink screen that a pop could come back to waits. A wait
// anywhere else keeps layers alive that nothing will show again.
describe("resolveFreezeRestDelay", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("waits only for the just-covered screen on desktop Blink", () => {
    vi.stubGlobal("navigator", { ...CHROMIUM, maxTouchPoints: 0 });

    expect(resolveFreezeRestDelay("deferred")).toBeGreaterThan(0);
    expect(resolveFreezeRestDelay("immediate")).toBe(0);
  });

  it.each([
    ["touch Blink", { ...CHROMIUM, maxTouchPoints: 5 }],
    ["desktop WebKit", { platform: "MacIntel", maxTouchPoints: 0 }]
  ])("does not wait on %s", (_, navigator) => {
    vi.stubGlobal("navigator", navigator);

    expect(resolveFreezeRestDelay("deferred")).toBe(0);
  });
});
