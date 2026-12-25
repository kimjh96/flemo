import { describe, expect, it } from "vitest";

import layout from "@transition/layout";
import material from "@transition/material";
import none from "@transition/none";

import type { TransitionVariant } from "@transition/typing";

import overlay from "@transition/decorator/overlay";

describe("transition presets", () => {
  it("layout is named `layout` and uses opacity (no translation)", () => {
    expect(layout.name).toBe("layout");
    expect(layout.initial).toHaveProperty("opacity");
    expect(layout.initial).not.toHaveProperty("x");
    expect(layout.initial).not.toHaveProperty("y");
  });

  it("overlay authors no clock of its own", () => {
    // It used to restate cupertino's 0.7s on every variant, which is the
    // duplication that made the same dim unusable on any other preset.
    for (const variant of Object.keys(overlay.variants) as TransitionVariant[]) {
      expect(overlay.variants[variant].options?.duration).toBeUndefined();
      expect(overlay.variants[variant].options?.delay).toBeUndefined();
    }
  });

  it("only cupertino wears a dim, and the rest abstain on taste", () => {
    // Timing is no longer the reason any of them abstains: `layout` declines a
    // dim because nothing in it slides, not because it could not afford one.
    for (const preset of [layout, material, none]) {
      expect(preset.decoratorName).toBeUndefined();
    }
  });

  it("none keeps every variant empty (no animatable target)", () => {
    expect(none.name).toBe("none");
    expect(none.initial).toEqual({});
    for (const key of Object.keys(none.variants)) {
      expect(none.variants[key as keyof typeof none.variants].value).toEqual({});
    }
  });
});

describe("overlay decorator preset", () => {
  it("declares the overlay name and uses opacity + backgroundColor", () => {
    expect(overlay.name).toBe("overlay");
    expect(overlay.initial).toHaveProperty("opacity");
    expect(overlay.initial).toHaveProperty("backgroundColor");
  });
});
