import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import createNavigateStore from "@navigate/store";

import createMorphDragHandlers from "@morph/createMorphDragHandlers";
import { beginMorphSwipe } from "@morph/morphSwipe";

vi.mock("@morph/morphSwipe", () => ({ beginMorphSwipe: vi.fn() }));

// What each gesture's handle was told, in order. The staging itself is covered
// by morphSwipe.test.ts.
let calls: string[];

beforeEach(() => {
  calls = [];
  let gestures = 0;
  vi.mocked(beginMorphSwipe).mockImplementation(() => {
    const gesture = ++gestures;
    calls.push(`${gesture} begin`);
    return {
      active: true,
      scrub: (progress) => calls.push(`${gesture} scrub ${progress}`),
      settle: (committed, seconds) => calls.push(`${gesture} settle ${committed} ${seconds}`)
    };
  });
});

afterEach(() => vi.clearAllMocks());

describe("createMorphDragHandlers", () => {
  it("lands a gesture that never settled before it stages the next one", () => {
    const dragHandlers = createMorphDragHandlers(createNavigateStore());
    dragHandlers.onDragStart();
    dragHandlers.onDragProgress(0.4);

    dragHandlers.onDragStart();

    expect(calls).toEqual(["1 begin", "1 scrub 0.4", "1 settle false 0", "2 begin"]);
  });

  it("does not settle a finished gesture a second time", () => {
    const dragHandlers = createMorphDragHandlers(createNavigateStore());
    dragHandlers.onDragStart();
    dragHandlers.onDragSettle(true, 0.3);

    dragHandlers.onDragProgress(0.9);
    dragHandlers.onDragSettle(false, 0);
    dragHandlers.onDragStart();

    expect(calls).toEqual(["1 begin", "1 settle true 0.3", "2 begin"]);
  });
});
