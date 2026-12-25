import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resolvePlatformProfile, settleGateActive } from "@platform/profile";
import { resetSteadySixtyForTests } from "@platform/steadySixtyCadence";

// EVERY PER-BROWSER DECISION, ASSERTED PER ENVIRONMENT.
//
// Each of these was a `flemo:*` session key with a computed default and an
// override in both directions, and the defaults drifted from their own prose
// four keys at a time between 2026-08-17 and 08-19. The keys were removed on
// 2026-08-31 — a diagnostic surface has no business shipping to consumers —
// which leaves the computed default as the WHOLE behavior. There is no longer
// an override to fall back on if one of these is wrong, so the environments
// each decision claims are pinned here.

const NAV = navigator as { userAgentData?: unknown };
let originalDpr: number;

const setEnv = (over: {
  blink?: boolean;
  touch?: boolean;
  dpr?: number;
  android?: boolean;
  uaCh?: boolean;
  mac?: boolean;
}) => {
  const { blink = false, touch = false, dpr = 1, android = false, uaCh = true, mac = false } = over;
  if (blink && uaCh) NAV.userAgentData = { brands: [{ brand: "Chromium", version: "120" }] };
  else delete NAV.userAgentData;
  Object.defineProperty(navigator, "maxTouchPoints", { value: touch ? 5 : 0, configurable: true });
  // jsdom reports an empty platform, which is what keeps a default suite off
  // the desktop-Safari terms; the Mac platform is opt-in per environment.
  Object.defineProperty(navigator, "platform", {
    value: mac ? "MacIntel" : "",
    configurable: true
  });
  Object.defineProperty(navigator, "userAgent", {
    value: android ? "Mozilla/5.0 (Linux; Android 10; SM-N960N) AppleWebKit/537.36 Chrome/120" : "",
    configurable: true
  });
  Object.defineProperty(window, "devicePixelRatio", { value: dpr, configurable: true });
};

beforeEach(() => {
  originalDpr = window.devicePixelRatio;
  resetSteadySixtyForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete NAV.userAgentData;
  delete (navigator as unknown as Record<string, unknown>).maxTouchPoints;
  delete (navigator as unknown as Record<string, unknown>).userAgent;
  delete (navigator as unknown as Record<string, unknown>).platform;
  Object.defineProperty(window, "devicePixelRatio", { value: originalDpr, configurable: true });
  resetSteadySixtyForTests();
});

describe("the render-settle gate", () => {
  it("is OFF for desktop Blink on a Mac with no verdict", () => {
    // The Mac platform alone must not arm it: on Blink the compiled animation
    // is compositor-driven and rides main-thread stalls.
    setEnv({ blink: true, touch: false, dpr: 2, mac: true });
    expect(settleGateActive()).toBe(false);
  });

  it("is OFF for a non-Mac desktop non-Blink session", () => {
    setEnv({ blink: false, touch: false });
    expect(settleGateActive()).toBe(false);
  });
});

describe("the touch-WebKit opening set", () => {
  // One device round (a real iPhone, 2026-08-20/21) moved these from opt-in
  // probes to defaults, each with its own measured effect: the release
  // reconcile leaving the release frame (drops right after the release 61% ->
  // 32% of pushes) and the park-over hold painting the entering tiles during
  // the hold. They are scoped to the tier they were measured on.
  it("are ON for touch WebKit", () => {
    setEnv({ blink: false, touch: true });
    const profile = resolvePlatformProfile();
    expect(profile.deferReleaseCommit).toBe(true);
    expect(profile.parkOver).toBe(true);
  });

  it("are OFF for Blink and for desktop WebKit", () => {
    // Blink composites the transition, so a main-thread commit never eats a
    // present there; the head these are shaped around is a touch-WebKit tier.
    setEnv({ blink: true, touch: true });
    let profile = resolvePlatformProfile();
    expect(profile.deferReleaseCommit).toBe(false);
    expect(profile.parkOver).toBe(false);
    setEnv({ blink: false, touch: false, mac: true });
    profile = resolvePlatformProfile();
    expect(profile.deferReleaseCommit).toBe(false);
    expect(profile.parkOver).toBe(false);
  });
});
