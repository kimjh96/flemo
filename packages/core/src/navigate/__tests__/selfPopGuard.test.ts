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

  it("returns false when nothing was marked", () => {
    expect(consumeSelfInducedPop()).toBe(false);
  });

  it("consumes exactly one mark per call (FIFO counter)", () => {
    markSelfInducedPop();
    markSelfInducedPop();

    expect(consumeSelfInducedPop()).toBe(true);
    expect(consumeSelfInducedPop()).toBe(true);
    expect(consumeSelfInducedPop()).toBe(false);
  });

  it("repeated mark-and-consume cycles stay independent", () => {
    markSelfInducedPop();
    expect(consumeSelfInducedPop()).toBe(true);
    expect(consumeSelfInducedPop()).toBe(false);

    markSelfInducedPop();
    markSelfInducedPop();
    markSelfInducedPop();
    expect(consumeSelfInducedPop()).toBe(true);
    expect(consumeSelfInducedPop()).toBe(true);
    expect(consumeSelfInducedPop()).toBe(true);
    expect(consumeSelfInducedPop()).toBe(false);
  });

  it("a partial consume leaves the remainder available for later", () => {
    markSelfInducedPop();
    markSelfInducedPop();
    expect(consumeSelfInducedPop()).toBe(true);
    // 1 mark remains running. Should still resolve on the next call.
    expect(consumeSelfInducedPop()).toBe(true);
    expect(consumeSelfInducedPop()).toBe(false);
  });
});

describe("createSelfPopGuard", () => {
  it("returns false when nothing was marked", () => {
    const guard = createSelfPopGuard();
    expect(guard.consume()).toBe(false);
  });

  it("consumes exactly one mark per call", () => {
    const guard = createSelfPopGuard();
    guard.mark();
    guard.mark();

    expect(guard.consume()).toBe(true);
    expect(guard.consume()).toBe(true);
    expect(guard.consume()).toBe(false);
  });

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

  it("an instance guard is independent of the module-level default guard", () => {
    const guard = createSelfPopGuard();

    markSelfInducedPop();
    // The default guard's mark must not leak into the instance.
    expect(guard.consume()).toBe(false);
    // ...and the default still holds its own mark.
    expect(consumeSelfInducedPop()).toBe(true);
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
