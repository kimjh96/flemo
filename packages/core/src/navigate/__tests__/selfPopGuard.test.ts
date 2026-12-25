import { afterEach, describe, expect, it, vi } from "vitest";

import { TRANSITION_GATE_BACKSTOP_MS } from "@core/TaskManager";

import {
  consumeSelfInducedPop,
  createSelfPopGuard,
  markSelfInducedPop,
  selfInducedPopPending
} from "@navigate/selfPopGuard";

const drain = () => {
  while (consumeSelfInducedPop()) {
    /* drain remaining marks so test cases stay isolated */
  }
};

describe("selfPopGuard", () => {
  afterEach(drain);

  it("consumes exactly one mark per call (FIFO counter)", () => {
    markSelfInducedPop();
    markSelfInducedPop();

    expect(consumeSelfInducedPop()).toBe(true);
    expect(consumeSelfInducedPop()).toBe(true);
    expect(consumeSelfInducedPop()).toBe(false);
  });
});

describe("createSelfPopGuard", () => {
  it("instances are independent: one guard's mark is not seen by another", () => {
    const a = createSelfPopGuard();
    const b = createSelfPopGuard();

    a.mark();
    a.mark();

    // b never marked, so it stays empty while a still holds its two marks.
    expect(b.consume()).toBe(false);
    expect(a.consume()).toBe(true);
    expect(b.consume()).toBe(false);
    expect(a.consume()).toBe(true);
    expect(a.consume()).toBe(false);
  });

  it("is pending from a mark until its consume, then not", () => {
    const guard = createSelfPopGuard();
    expect(guard.pending()).toBe(false);

    guard.mark();
    expect(guard.pending()).toBe(true);

    expect(guard.consume()).toBe(true);
    expect(guard.pending()).toBe(false);
  });

  it("stops being pending once its newest mark outlives the gate backstop", () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    try {
      const guard = createSelfPopGuard();
      guard.mark();
      vi.advanceTimersByTime(TRANSITION_GATE_BACKSTOP_MS - 1);
      expect(guard.pending()).toBe(true);

      vi.advanceTimersByTime(1);
      expect(guard.pending()).toBe(false);
      // The mark itself is untouched: its late popstate is still consumed.
      expect(guard.consume()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("never reports pending without a clock, yet still consumes its mark", () => {
    vi.stubGlobal("performance", undefined);
    try {
      const guard = createSelfPopGuard();
      guard.mark();
      expect(guard.pending()).toBe(false);
      expect(guard.consume()).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("the module-level default guard reports its own pending mark", () => {
    expect(selfInducedPopPending()).toBe(false);
    markSelfInducedPop();
    expect(selfInducedPopPending()).toBe(true);
    expect(consumeSelfInducedPop()).toBe(true);
    expect(selfInducedPopPending()).toBe(false);
  });
});
