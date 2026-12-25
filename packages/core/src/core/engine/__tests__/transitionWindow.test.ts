import { afterEach, describe, expect, it, vi } from "vitest";

import { transitionMap } from "@transition/transition";

import createTransitionEngine from "@core/engine/createTransitionEngine";
import {
  beginTransitionWindow,
  transitionWindowActive,
  onTransitionWindowIdle,
  resetTransitionWindowForTests
} from "@core/engine/transitionWindow";
import { reportDisplayIntervalMs } from "@platform/displayCadence";

// The global transition-window latch (transitionWindow.ts): insertion-time machinery
// outside the engine's drive learns a navigation is mid-transition and defers
// visible reveals to its rest.

describe("transitionWindow", () => {
  afterEach(resetTransitionWindowForTests);

  it("runs an idle callback immediately when no window is open", () => {
    const callback = vi.fn();
    onTransitionWindowIdle(callback);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("defers idle callbacks until every nested window releases", () => {
    const callback = vi.fn();
    const releaseOuter = beginTransitionWindow();
    const releaseInner = beginTransitionWindow();
    onTransitionWindowIdle(callback);
    expect(transitionWindowActive()).toBe(true);

    releaseInner();
    expect(callback).not.toHaveBeenCalled();
    releaseOuter();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(transitionWindowActive()).toBe(false);
  });

  it("a double release is a no-op (the composed release can run once per path)", () => {
    const release = beginTransitionWindow();
    release();
    release();
    expect(transitionWindowActive()).toBe(false);
    const callback = vi.fn();
    onTransitionWindowIdle(callback);
    expect(callback).toHaveBeenCalledTimes(1);
  });
});

describe("engine wiring", () => {
  afterEach(resetTransitionWindowForTests);

  it("a transitional drive opens the transition window and its landing closes it", () => {
    const scope = document.createElement("div");
    document.body.appendChild(scope);
    const engine = createTransitionEngine({
      getTransitionTaskId: vi.fn(() => null),
      setDragStatus: vi.fn(),
      setReplaceTransitionStatus: vi.fn()
    });
    expect(transitionMap.get("cupertino")).toBeTruthy();
    const cleanup = engine.driveScreenLifecycle({
      getElements: () => ({ scope, decorator: null, bars: [] }),
      transitionName: "cupertino" as never,
      prevTransitionName: "cupertino" as never,
      status: "REPLACING",
      isActive: true,
      animHoldReleased: true
    });
    expect(transitionWindowActive()).toBe(true);
    cleanup();
    // The hold outlives the drive; an interrupting transition with a flipped
    // role consumes the composed release before its own first frame.
    const cleanupInterrupt = engine.driveScreenLifecycle({
      getElements: () => ({ scope, decorator: null, bars: [] }),
      transitionName: "cupertino" as never,
      prevTransitionName: "cupertino" as never,
      status: "POPPING",
      isActive: true,
      animHoldReleased: true
    });
    expect(transitionWindowActive()).toBe(false);
    cleanupInterrupt();
    scope.remove();
  });
});

// The learned display cadence (displayCadence.ts): high-refresh
// Blink (measured 36% partial presents on the 120Hz player) and desktop
// WebKit (rAF capped at 60Hz against the panel's 120) both route to the
// compositor-driven compiled tier; phones and 60Hz displays keep the
// device-verified player.
describe("compiled-tier routing", () => {
  const asBlink = <T>(run: () => T): T => {
    const nav = navigator as { userAgentData?: unknown };
    nav.userAgentData = { brands: [{ brand: "Chromium", version: "120" }] };
    try {
      return run();
    } finally {
      delete nav.userAgentData;
    }
  };

  afterEach(() => {
    reportDisplayIntervalMs(1000 / 60); // restore the 60Hz-nominal seed
  });

  it("the compiled tier reshapes the scope easing with the landing governor", () => {
    reportDisplayIntervalMs(8.3);
    asBlink(() => {
      const scope = document.createElement("div");
      Object.defineProperty(scope, "clientWidth", { value: 1200, configurable: true });
      Object.defineProperty(scope, "clientHeight", { value: 800, configurable: true });
      document.body.appendChild(scope);
      const engine = createTransitionEngine({
        getTransitionTaskId: vi.fn(() => "task-govern"),
        setDragStatus: vi.fn(),
        setReplaceTransitionStatus: vi.fn()
      });
      const cleanup = engine.driveScreenLifecycle({
        getElements: () => ({ scope, decorator: null, bars: [] }),
        transitionName: "cupertino" as never,
        prevTransitionName: "cupertino" as never,
        status: "PUSHING",
        isActive: true,
        animHoldReleased: true
      });
      // SETTLED 2026-08-18: the desktop landing governor is GONE — its
      // one-device-px staircase was live-judged as the pop "드르륵" and its
      // removal fixed it. Desktop compiled transitions play the authored curve
      // untouched; the governor remains a touch-tier mechanism only.
      expect(scope.style.animationTimingFunction).toBe("");
      cleanup();
      scope.remove();
    });
  });
});
