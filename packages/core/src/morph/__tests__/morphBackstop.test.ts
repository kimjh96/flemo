import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMorphBackstop } from "@morph/morphBackstop";

// THE NET ASKS THE TRAVEL BEFORE IT LANDS IT (flemo#589).
//
// A stall is modelled by what it leaves behind: the deadline has passed on the
// wall clock and the travel's own clock has barely moved.

const NAME = "flemo-morph-t1-travel";
const SPAN_MS = 400;
const MARGIN_MS = 250;

interface Travel {
  animationName?: string;
  playState: AnimationPlayState;
  playbackRate: number;
  effect: { getComputedTiming: () => { localTime: number | null; endTime: number } } | null;
}

describe("createMorphBackstop", () => {
  let element: HTMLElement;
  let land: ReturnType<typeof vi.fn<() => void>>;
  let at: number | null;
  let travel: Travel;

  beforeEach(() => {
    vi.useFakeTimers();
    element = document.createElement("div");
    land = vi.fn<() => void>();
    at = 0;
    travel = {
      animationName: NAME,
      playState: "running",
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ localTime: at, endTime: SPAN_MS }) }
    };
    element.getAnimations = () => [travel] as unknown as Animation[];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const arm = () => {
    const net = createMorphBackstop(element, NAME, land);
    net.arm(SPAN_MS / 1000);
    return net;
  };
  const passDeadline = () => vi.advanceTimersByTime(SPAN_MS + MARGIN_MS);

  it("waits out the time a running travel has left, then lands it if no end came", () => {
    arm();
    at = 100;
    passDeadline();
    expect(land).not.toHaveBeenCalled();

    at = SPAN_MS;
    vi.advanceTimersByTime(300 + MARGIN_MS - 1);
    expect(land).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(land).toHaveBeenCalledTimes(1);
  });

  it("keeps waiting for as long as stalls keep coming and the travel keeps moving", () => {
    arm();
    for (const reached of [0, 50, 120, 390]) {
      at = reached;
      passDeadline();
      expect(land).not.toHaveBeenCalled();
    }
  });

  it("lets a held travel start and run to its end", () => {
    arm();
    travel.playState = "paused";
    passDeadline();
    expect(land).not.toHaveBeenCalled();

    travel.playState = "running";
    at = 200;
    passDeadline();
    expect(land).not.toHaveBeenCalled();
  });

  it.each(["paused", "running"] as const)(
    "lands a travel that reports %s and has not moved since it was last asked",
    (playState) => {
      arm();
      travel.playState = playState;
      at = 150;
      passDeadline();
      expect(land).not.toHaveBeenCalled();
      passDeadline();
      expect(land).toHaveBeenCalledTimes(1);
    }
  );

  it("counts the time left at the speed a release plays the travel", () => {
    arm();
    travel.playbackRate = 0.5;
    at = 300;
    passDeadline();
    vi.advanceTimersByTime(200 + MARGIN_MS - 1);
    expect(land).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(land).toHaveBeenCalledTimes(1);
  });

  it.each<[string, () => void]>([
    ["is finished", () => (travel.playState = "finished")],
    ["is idle", () => (travel.playState = "idle")],
    ["is past its end with the end still queued", () => (at = SPAN_MS)],
    ["has no time to read", () => (at = null)],
    ["has no effect", () => (travel.effect = null)],
    ["is gone, with only another animation left", () => (travel.animationName = "app-pulse")],
    [
      "cannot be asked, on a host without getAnimations",
      () => delete (element as { getAnimations?: unknown }).getAnimations
    ]
  ])("lands at its first deadline when the travel %s", (_, arrange) => {
    arm();
    arrange();
    passDeadline();
    expect(land).toHaveBeenCalledTimes(1);
  });

  it("never lands while put away, and starts over when armed again", () => {
    const net = arm();
    travel.playState = "paused";
    passDeadline();
    net.clear();
    vi.advanceTimersByTime(10_000);
    expect(land).not.toHaveBeenCalled();

    // The pose it was last seen at belongs to the wait that was put away.
    net.arm(SPAN_MS / 1000);
    passDeadline();
    expect(land).not.toHaveBeenCalled();
    passDeadline();
    expect(land).toHaveBeenCalledTimes(1);
  });
});
