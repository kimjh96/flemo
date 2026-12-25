import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import TaskManager from "@core/TaskManager";

import { animationName } from "@transition/compileTransitionStyles";
import createTransition from "@transition/createTransition";

import { transitionMap } from "@transition/transition";

import createTransitionEngine from "@core/engine/createTransitionEngine";

import type { TransitionEngineDeps } from "@core/engine/types";

// ─────────────────────────────────────────────────────────────────────────────
// The restart watchdog after a renderer stall (#581).
//
// A stall longer than the watchdog's deadline lets the overdue timer task run
// before the rendering step that dispatches `animationend`. The animation was
// never lost: it is still on its clock, or already past its end with the end
// queued behind the stalled frame. Replaying it from `from` there shows the
// move most of the way in, then frames of nothing, then the whole move again.
// The watchdog asks the animation before it restarts; only an animation that
// is absent, idle, or paused after the hold released is a lost signal.
// ─────────────────────────────────────────────────────────────────────────────

// delay 0, duration 0.15 → span 150ms, watchdog deadline 400ms. Mismatched
// clipPath templates keep the screen on the compiled-CSS path.
const SLIDE = "sw-slide" as never;
const slide = createTransition({
  name: SLIDE,
  initial: { x: "100%", clipPath: "inset(0 0 0 100%)" },
  idle: { value: { x: 0, clipPath: "inset(0)" }, options: { duration: 0 } },
  enter: { value: { x: 0, clipPath: "inset(0)" }, options: { duration: 0.15 } },
  enterBack: { value: { x: "100%" }, options: { duration: 0.15 } },
  exit: { value: { x: "-1%", clipPath: "inset(0 0 0 100%)" }, options: { duration: 0.15 } },
  exitBack: { value: { x: 0 }, options: { duration: 0.15 } }
});

const ACTIVE = animationName("screen", SLIDE, "REPLACING-true");

const endEvent = (name: string, elapsedSeconds = 0.15) => {
  const event = new Event("animationend");
  Object.defineProperty(event, "animationName", { value: name });
  Object.defineProperty(event, "elapsedTime", { value: elapsedSeconds });
  return event as AnimationEvent;
};

// The shape the watchdog reads off getAnimations(): the CSS animation's name,
// its play state, and where its local time stands against its end.
const animation = (playState: AnimationPlayState, localTime: number | null, name = ACTIVE) =>
  ({
    animationName: name,
    playState,
    effect: { getComputedTiming: () => ({ localTime, endTime: 150 }) }
  }) as unknown as Animation;

// A Web Animation is not a CSSAnimation, so it carries no `animationName`.
const nameless = (source: Animation) => ({ ...source, animationName: undefined }) as Animation;

describe("createTransitionEngine watchdog after a renderer stall", () => {
  let deps: TransitionEngineDeps;
  let resolveSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    transitionMap.set(SLIDE, slide);
    deps = {
      getTransitionTaskId: vi.fn(() => "task-1"),
      setDragStatus: vi.fn(),
      setReplaceTransitionStatus: vi.fn()
    };
    resolveSpy = vi.spyOn(TaskManager, "resolveTask").mockResolvedValue(true);
  });

  afterEach(() => {
    transitionMap.delete(SLIDE);
    resolveSpy.mockRestore();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  const drive = (scope: HTMLElement) =>
    createTransitionEngine(deps).driveScreenLifecycle({
      getElements: () => ({ scope }),
      transitionName: SLIDE,
      prevTransitionName: SLIDE,
      status: "REPLACING",
      isActive: true,
      animHoldReleased: true
    });

  const newScope = (animations: () => Animation[]) => {
    const scope = document.createElement("div");
    document.body.appendChild(scope);
    scope.getAnimations = animations;
    return scope;
  };

  it("does not replay a move still on its clock: it waits for the time left, then its end", () => {
    // The stall froze the timeline at 120 of 150ms; the overdue watchdog runs first.
    let current = animation("running", 120);
    const scope = newScope(() => [current]);
    const removeSpy = vi.spyOn(scope.style, "removeProperty");
    const dispose = drive(scope);

    vi.advanceTimersByTime(400);
    expect(removeSpy).not.toHaveBeenCalledWith("animation");
    expect(resolveSpy).not.toHaveBeenCalled();

    // The rendering step runs: the animation is past its end and its end arrives.
    current = animation("finished", 150);
    scope.dispatchEvent(endEvent(ACTIVE));
    vi.advanceTimersByTime(100);
    expect(resolveSpy).toHaveBeenCalledWith("task-1");
    expect(removeSpy).not.toHaveBeenCalledWith("animation");

    removeSpy.mockRestore();
    dispose();
  });

  it("re-arms a running move for the time left on its clock, then restarts one that is gone", () => {
    let current = [animation("running", 120)];
    const scope = newScope(() => current);
    const removeSpy = vi.spyOn(scope.style, "removeProperty");
    const dispose = drive(scope);

    vi.advanceTimersByTime(400);
    current = [];
    // 30ms left plus the watchdog's 250ms margin: no restart inside that window.
    vi.advanceTimersByTime(279);
    expect(removeSpy).not.toHaveBeenCalledWith("animation");
    expect(resolveSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(removeSpy).toHaveBeenCalledWith("animation");

    removeSpy.mockRestore();
    dispose();
  });

  it("waits one rendering step for the end of a move already past it", () => {
    const scope = newScope(() => [animation("finished", 150)]);
    const removeSpy = vi.spyOn(scope.style, "removeProperty");
    const dispose = drive(scope);

    vi.advanceTimersByTime(400);
    expect(removeSpy).not.toHaveBeenCalledWith("animation");
    expect(resolveSpy).not.toHaveBeenCalled();

    // The rendering step dispatches the queued end.
    scope.dispatchEvent(endEvent(ACTIVE));
    vi.advanceTimersByTime(100);
    expect(resolveSpy).toHaveBeenCalledTimes(1);
    expect(resolveSpy).toHaveBeenCalledWith("task-1");
    expect(removeSpy).not.toHaveBeenCalledWith("animation");

    removeSpy.mockRestore();
    dispose();
  });

  it("resolves a move past its end whose end never comes, without replaying it", () => {
    const scope = newScope(() => [animation("finished", 150)]);
    const removeSpy = vi.spyOn(scope.style, "removeProperty");
    const dispose = drive(scope);

    vi.advanceTimersByTime(400);
    // A rendering step passes and no end was dispatched: the move was shown whole.
    vi.advanceTimersByTime(100);
    expect(resolveSpy).toHaveBeenCalledWith("task-1");
    expect(removeSpy).not.toHaveBeenCalledWith("animation");

    removeSpy.mockRestore();
    dispose();
  });

  it("reads a move still called running at its end as finished", () => {
    const scope = newScope(() => [animation("running", 150)]);
    const removeSpy = vi.spyOn(scope.style, "removeProperty");
    const dispose = drive(scope);

    vi.advanceTimersByTime(400);
    vi.advanceTimersByTime(100);
    expect(resolveSpy).toHaveBeenCalledWith("task-1");
    expect(removeSpy).not.toHaveBeenCalledWith("animation");

    removeSpy.mockRestore();
    dispose();
  });

  it("resolves a move past its end while rAF is suspended, on the timer fallback", () => {
    const scope = newScope(() => [animation("finished", 150)]);
    const removeSpy = vi.spyOn(scope.style, "removeProperty");
    const dispose = drive(scope);

    vi.advanceTimersByTime(399);
    // A background tab: frames are accepted and never run.
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    vi.advanceTimersByTime(1);
    expect(rafSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(99);
    expect(resolveSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(resolveSpy).toHaveBeenCalledTimes(1);
    expect(resolveSpy).toHaveBeenCalledWith("task-1");
    expect(removeSpy).not.toHaveBeenCalledWith("animation");

    rafSpy.mockRestore();
    removeSpy.mockRestore();
    dispose();
  });

  it("drops the timer fallback with the pass that armed it", () => {
    const scope = newScope(() => [animation("finished", 150)]);
    const dispose = drive(scope);

    vi.advanceTimersByTime(399);
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    vi.advanceTimersByTime(1);
    dispose();
    vi.advanceTimersByTime(100);
    expect(resolveSpy).not.toHaveBeenCalled();

    rafSpy.mockRestore();
  });

  it.each([
    ["absent", () => [] as Animation[]],
    ["idle", () => [animation("idle", null)]],
    ["paused", () => [animation("paused", 60)]],
    ["another transition's", () => [animation("running", 60, "flemo-screen-other-REPLACING-true")]],
    ["a nameless Web Animation", () => [nameless(animation("running", 60))]],
    ["running with no time to read", () => [animation("running", null)]]
  ])("still replays from `from` when the move is %s: its signal was lost", (_, animations) => {
    const scope = newScope(animations);
    const removeSpy = vi.spyOn(scope.style, "removeProperty");
    const dispose = drive(scope);

    vi.advanceTimersByTime(400);
    expect(removeSpy).toHaveBeenCalledWith("animation");
    expect(resolveSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(resolveSpy).toHaveBeenCalledWith("task-1");

    removeSpy.mockRestore();
    dispose();
  });
});
