import { describe, expect, it } from "vitest";

import { layerSlotLevel } from "@dom/stacking";
import resolveDecoratorPlacement from "@screen/resolveDecoratorPlacement";

const layerHost = document.createElement("div");

describe("resolveDecoratorPlacement", () => {
  it("stays in the screen while no overlay has left it", () => {
    expect(resolveDecoratorPlacement({ hasLayerSlot: false, layerHost, stackPosition: 2 })).toEqual(
      { place: "screen" }
    );
  });

  it("follows an overlay out, over it and under the next screen's", () => {
    const placement = resolveDecoratorPlacement({
      hasLayerSlot: true,
      layerHost,
      stackPosition: 2
    });

    if (placement.place !== "layer") throw new Error(`drawn in: ${placement.place}`);
    expect(placement.host).toBe(layerHost);
    expect(placement.level).toBeGreaterThan(layerSlotLevel(2));
    expect(placement.level).toBeLessThan(layerSlotLevel(3));
  });

  it("is not drawn in the screen while the overlay waits for its host", () => {
    expect(
      resolveDecoratorPlacement({ hasLayerSlot: true, layerHost: null, stackPosition: 2 })
    ).toEqual({ place: "nowhere" });
  });
});
