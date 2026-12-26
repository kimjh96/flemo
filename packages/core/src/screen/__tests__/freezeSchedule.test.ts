import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { scheduleFreeze, scheduleHide, settleFrozen, settleHidden } from "@screen/freezeSchedule";

const CHROMIUM = { userAgentData: { brands: [{ brand: "Chromium" }] } };
const DESKTOP_BLINK = { ...CHROMIUM, maxTouchPoints: 0 };

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("freezing a covered screen", () => {
  it("wakes and freezes in the same commit, except for the just-covered screen", () => {
    expect(settleFrozen("live", true)).toBe(false);
    expect(settleFrozen("immediate", false)).toBe(true);
    expect(settleFrozen("deferred", false)).toBe(false);
    expect(settleFrozen("deferred", true)).toBe(true);
  });

  it("starts a screen that mounts already covered frozen", () => {
    expect(settleFrozen("deferred")).toBe(true);
    expect(settleFrozen("live")).toBe(false);
  });

  it("freezes the just-covered screen after a wait", () => {
    const freeze = vi.fn();
    scheduleFreeze("deferred", false, freeze);

    expect(freeze).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(freeze).toHaveBeenCalledTimes(1);
  });

  it("drops the wait when a new transition starts first", () => {
    const freeze = vi.fn();
    scheduleFreeze("deferred", false, freeze)?.();

    vi.runAllTimers();
    expect(freeze).not.toHaveBeenCalled();
  });

  it("schedules nothing for a screen the commit already settled", () => {
    scheduleFreeze("live", false, vi.fn());
    scheduleFreeze("deferred", true, vi.fn());

    expect(vi.getTimerCount()).toBe(0);
  });
});

// Only a desktop Blink screen that a pop could come back to waits. A wait
// anywhere else keeps layers alive that nothing will show again.
describe("hiding a frozen screen", () => {
  const pending = { freeze: true, hidden: false, mode: "deferred" } as const;

  it("wakes in the same commit, and starts hidden when it mounts frozen", () => {
    expect(settleHidden(false, true)).toBe(false);
    expect(settleHidden(true, false)).toBe(false);
    expect(settleHidden(true)).toBe(true);
  });

  it("waits for the just-covered screen on desktop Blink, until a pop cancels it", () => {
    vi.stubGlobal("navigator", DESKTOP_BLINK);
    const hide = vi.fn();
    const cancelled = vi.fn();
    scheduleHide(pending, hide);
    scheduleHide(pending, cancelled)?.();

    expect(hide).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(hide).toHaveBeenCalledTimes(1);
    expect(cancelled).not.toHaveBeenCalled();
  });

  it.each([
    ["a deep screen on desktop Blink", "immediate", DESKTOP_BLINK],
    ["touch Blink", "deferred", { ...CHROMIUM, maxTouchPoints: 5 }],
    ["desktop WebKit", "deferred", { platform: "MacIntel", maxTouchPoints: 0 }]
  ] as const)("does not wait for %s", (_, mode, navigator) => {
    vi.stubGlobal("navigator", navigator);
    const hide = vi.fn();
    scheduleHide({ ...pending, mode }, hide);

    expect(hide).toHaveBeenCalledTimes(1);
  });

  it("waits when it is not told why the screen froze", () => {
    vi.stubGlobal("navigator", DESKTOP_BLINK);
    const hide = vi.fn();
    scheduleHide({ freeze: true, hidden: false }, hide);

    expect(hide).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it("leaves a live or already hidden screen alone", () => {
    const hide = vi.fn();
    scheduleHide({ ...pending, freeze: false }, hide);
    scheduleHide({ ...pending, hidden: true }, hide);

    vi.runAllTimers();
    expect(hide).not.toHaveBeenCalled();
  });
});
