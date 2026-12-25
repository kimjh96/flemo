import { describe, expect, it } from "vitest";

import cupertino from "@transition/cupertino";
import { resolveVariantFromValue, resolveVariantMotion } from "@transition/variantMotion";

describe("variantMotion", () => {
  it("resolves initial-based and variant-based from values", () => {
    expect(resolveVariantFromValue(cupertino, "PUSHING-true")).toBe(cupertino.initial);
    expect(resolveVariantFromValue(cupertino, "POPPING-true")).toBe(
      cupertino.variants["IDLE-true"].value
    );
    expect(resolveVariantFromValue(cupertino, "IDLE-true")).toBeNull();
  });

  it("returns a full motion spec for an animated variant", () => {
    const motion = resolveVariantMotion(cupertino, "PUSHING-true")!;
    expect(motion.from).toBe(cupertino.initial);
    expect(motion.to).toBe(cupertino.variants["PUSHING-true"].value);
    expect(motion.duration).toBeCloseTo(0.7);
    expect(motion.delay).toBe(0);
    expect(motion.ease).toEqual([0.32, 0.72, 0, 1]);
  });

  it("returns null for rest variants and zero-duration variants", () => {
    expect(resolveVariantMotion(cupertino, "COMPLETED-true")).toBeNull();
    expect(resolveVariantMotion(cupertino, "IDLE-false")).toBeNull();
    // idle has duration 0.
    const idleLike = {
      initial: cupertino.initial,
      variants: {
        ...cupertino.variants,
        "PUSHING-true": { value: { x: 0 }, options: { duration: 0 } }
      }
    };
    expect(resolveVariantMotion(idleLike as never, "PUSHING-true")).toBeNull();
  });
});
