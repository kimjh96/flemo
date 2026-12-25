import { describe, expect, it } from "vitest";

import type { TransitionTarget } from "@transition/cssTypes";

import createDecorator from "@transition/decorator/createDecorator";

declare module "@transition/decorator/typing" {
  interface RegisterDecorator {
    "deco-basic": "deco-basic";
  }
}

const v = (value: TransitionTarget, duration = 0.3) => ({ value, options: { duration } });

describe("createDecorator", () => {
  it("idle covers every variant where this decorator should hold its resting position", () => {
    const idle = v({ opacity: 0.1 });
    const enter = v({ opacity: 1 });
    const exit = v({ opacity: 0 });
    const d = createDecorator({
      name: "deco-basic",
      initial: { opacity: 0 },
      idle,
      enter,
      exit
    });
    // Active rest, inactive rest, the *new* screen during PUSH/REPLACE, the
    // active screen leaving on POP, and the active screen settled at
    // COMPLETED, all sit at `idle`. The entering screen MUST land here so
    // overlays don't flash on top of the new screen.
    expect(d.variants["IDLE-true"]).toBe(idle);
    expect(d.variants["IDLE-false"]).toBe(idle);
    expect(d.variants["PUSHING-true"]).toBe(idle);
    expect(d.variants["REPLACING-true"]).toBe(idle);
    expect(d.variants["POPPING-true"]).toBe(idle);
    expect(d.variants["COMPLETED-true"]).toBe(idle);
  });

  it("options spread onto the decorator", () => {
    const onSwipe = () => undefined;
    const d = createDecorator({
      name: "deco-basic",
      initial: {},
      idle: v({}, 0),
      enter: v({}),
      exit: v({}),
      options: { onSwipe } as unknown as {
        onSwipe: typeof onSwipe;
      }
    });
    expect((d as unknown as { onSwipe: typeof onSwipe }).onSwipe).toBe(onSwipe);
  });
});
