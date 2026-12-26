import { afterEach, describe, expect, it, vi } from "vitest";

import { ANIM_HOLD } from "@dom/attributes";

import resolveAnimHold, { parkSurvivesRelease } from "@screen/resolveAnimHold";

afterEach(() => vi.unstubAllGlobals());

// WebKit exposes no userAgentData; touch points are what separate it from the desktop.
const useWebKit = ({ touch }: { touch: boolean }) =>
  vi.stubGlobal("navigator", { maxTouchPoints: touch ? 5 : 0, platform: "", userAgent: "" });

const covered = { held: true, partnerOpaque: true };

describe("resolveAnimHold", () => {
  it("parks a pop's returning screen under an opaque top", () => {
    expect(resolveAnimHold({ ...covered, isActive: false, status: "POPPING" })).toBe(
      ANIM_HOLD.PARK
    );
  });

  it("never parks a pop's leaving top, which would expose the returning screen", () => {
    expect(resolveAnimHold({ ...covered, isActive: true, status: "POPPING" })).toBe(ANIM_HOLD.HELD);
  });

  it.each(["PUSHING", "REPLACING"] as const)(
    "parks the entering screen of %s above its cover on touch WebKit and beneath it elsewhere",
    (status) => {
      useWebKit({ touch: true });
      expect(resolveAnimHold({ ...covered, isActive: true, status })).toBe(ANIM_HOLD.PARK_OVER);
      useWebKit({ touch: false });
      expect(resolveAnimHold({ ...covered, isActive: true, status })).toBe(ANIM_HOLD.PARK_UNDER);
    }
  );

  it("holds in place when the partner would let the park shine through", () => {
    const seeThrough = { held: true, partnerOpaque: false };
    expect(resolveAnimHold({ ...seeThrough, isActive: false, status: "POPPING" })).toBe(
      ANIM_HOLD.HELD
    );
    expect(resolveAnimHold({ ...seeThrough, isActive: true, status: "PUSHING" })).toBe(
      ANIM_HOLD.HELD
    );
  });

  it("reports a released animation whatever else is true", () => {
    expect(resolveAnimHold({ ...covered, held: false, isActive: false, status: "POPPING" })).toBe(
      ANIM_HOLD.RELEASED
    );
  });
});

describe("parkSurvivesRelease", () => {
  it("drops the park that only a z-index was hiding", () => {
    expect(parkSurvivesRelease(ANIM_HOLD.PARK_OVER)).toBe(true);
    expect(parkSurvivesRelease(ANIM_HOLD.PARK)).toBe(true);
    expect(parkSurvivesRelease(ANIM_HOLD.PARK_UNDER)).toBe(false);
  });
});
