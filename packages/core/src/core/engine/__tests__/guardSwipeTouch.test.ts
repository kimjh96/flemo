import { describe, expect, it, vi } from "vitest";

import guardSwipeTouch from "@core/engine/guardSwipeTouch";

const setup = () => {
  const scope = document.createElement("div");
  const controller = { shouldPreventTouch: vi.fn(() => true), abandon: vi.fn() };
  const release = guardSwipeTouch(scope, controller);
  const touchMove = () => {
    const event = new Event("touchmove", { cancelable: true });
    scope.dispatchEvent(event);
    return event;
  };
  return { controller, release, touchMove };
};

describe("guardSwipeTouch", () => {
  it("stops native scrolling only while the swipe owns the touch", () => {
    const { controller, touchMove } = setup();
    expect(touchMove().defaultPrevented).toBe(true);

    controller.shouldPreventTouch.mockReturnValue(false);

    expect(touchMove().defaultPrevented).toBe(false);
  });

  it("abandons the running gesture on cleanup, so a revived screen can scroll", () => {
    const { controller, release, touchMove } = setup();

    release();

    expect(controller.abandon).toHaveBeenCalledTimes(1);
    expect(touchMove().defaultPrevented).toBe(false);
  });
});
