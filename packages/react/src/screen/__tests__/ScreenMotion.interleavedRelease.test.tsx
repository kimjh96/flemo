import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { TransitionName } from "@flemo/core";

import ScreenContext, { type ScreenContextProps } from "@screen/ScreenContext";
import ScreenMotion from "@screen/ScreenMotion";

import { createTestStores } from "@stores/__tests__/testUtils";
import StoreContext from "@stores/StoreContext";

// Touch WebKit reconciles React's state one frame after the DOM was released.
// A commit landing in between still holds the paused state, and rendering it
// froze a running transition for about 250 ms (traced 2026-08-18). React writes
// an attribute only when its rendered value changes, so the commit has to change
// the hold's form to do that: here the screen underneath turns out opaque, which
// turns a hold in place into a park.

// One 60 Hz frame, so the timers that bound the hold age along with the frames.
const FRAME_MS = 16;

const cupertino = "cupertino" as TransitionName;

const top: ScreenContextProps = {
  id: "top",
  isActive: true,
  isRoot: false,
  isPrev: false,
  zIndex: 1,
  pathname: "/",
  params: {},
  transitionName: cupertino,
  prevTransitionName: cupertino,
  routePath: "/"
};

let frames: FrameRequestCallback[];

beforeEach(() => {
  vi.useFakeTimers();
  frames = [];
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) =>
    frames.push(callback)
  );
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
  Object.defineProperty(navigator, "maxTouchPoints", { value: 5, configurable: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete (navigator as unknown as Record<string, unknown>).maxTouchPoints;
});

const nextFrame = () =>
  act(async () => {
    frames.splice(0).forEach((callback) => callback(0));
    await vi.advanceTimersByTimeAsync(FRAME_MS);
  });

const isHeld = (scope: Element) => scope.getAttribute("data-flemo-anim-hold") !== "false";

it("keeps a released transition running through a commit that lands before the reconcile", async () => {
  const stores = createTestStores();
  stores.navigate.setState({ status: "PUSHING", transitionTaskId: "task-1" });
  stores.history.setState({
    index: 1,
    histories: ["below", "top"].map((id) => ({
      id,
      pathname: "/",
      params: {},
      transitionName: cupertino
    }))
  });
  const { getByTestId } = render(
    <StoreContext.Provider value={stores}>
      <ScreenContext.Provider value={top}>
        <ScreenMotion data-testid="top" />
      </ScreenContext.Provider>
    </StoreContext.Provider>
  );
  const scope = getByTestId("top");
  expect(isHeld(scope)).toBe(true);

  // One frame at a time, so the commit below lands right after the DOM release.
  // The release's own backstop bounds the loop: well under a hundred frames.
  for (let frame = 0; frame < 100 && isHeld(scope); frame += 1) await nextFrame();
  expect(isHeld(scope)).toBe(false);

  act(() => stores.screen.setState({ screenSurfaces: { below: { opaqueBackground: true } } }));

  expect(isHeld(scope)).toBe(false);
});
