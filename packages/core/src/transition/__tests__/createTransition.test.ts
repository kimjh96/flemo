import { describe, expect, it } from "vitest";

import createTransition from "@transition/createTransition";

import type { TransitionTarget } from "@transition/cssTypes";

declare module "@transition/typing" {
  interface RegisterTransition {
    "ct-basic": "ct-basic";
    "ct-options-spread": "ct-options-spread";
    "ct-asymmetric": "ct-asymmetric";
  }
}

const makeVariant = (value: TransitionTarget, duration = 0.3) => ({
  value,
  options: { duration }
});

describe("createTransition", () => {
  it("idle is mirrored across both IDLE-true and IDLE-false variants", () => {
    const idle = makeVariant({ x: 0 }, 0);
    const t = createTransition({
      name: "ct-basic",
      initial: { x: "100%" },
      idle,
      enter: makeVariant({ x: 0 }),
      enterBack: makeVariant({ x: "100%" }),
      exit: makeVariant({ x: -100 }),
      exitBack: makeVariant({ x: 0 })
    });
    expect(t.variants["IDLE-true"]).toBe(idle);
    expect(t.variants["IDLE-false"]).toBe(idle);
  });

  it("options spread onto the transition (decoratorName + the declared swipe)", () => {
    const onStart = async () => true;
    const onMove = () => 0;
    const onEnd = async () => false;
    const swipe = { direction: "x" as const, threshold: 40, velocity: 300, onStart, onMove, onEnd };
    const t = createTransition({
      name: "ct-options-spread",
      initial: { x: "100%" },
      idle: makeVariant({ x: 0 }, 0),
      enter: makeVariant({ x: 0 }),
      enterBack: makeVariant({ x: "100%" }),
      exit: makeVariant({ x: -100 }),
      exitBack: makeVariant({ x: 0 }),
      options: { decoratorName: "overlay", swipe }
    });
    expect(t.decoratorName).toBe("overlay");
    // One object, carried across whole. It used to be four sibling keys, and
    // the union they discriminated is why reading them needed a witness first.
    expect(t.swipe).toBe(swipe);
    expect(t.swipe?.direction).toBe("x");
    expect(t.swipe?.onMove).toBe(onMove);
  });
});
