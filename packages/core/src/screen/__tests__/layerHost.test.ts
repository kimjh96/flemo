import { describe, expect, it } from "vitest";

import createLayerSlotRegistry from "@screen/createLayerSlotRegistry";
import resolveLayerHost from "@screen/resolveLayerHost";

describe("the layer host", () => {
  it("is the outermost screen's, and a nested screen renders none", () => {
    expect(resolveLayerHost({ inherited: "outer", own: null })).toEqual({
      host: "outer",
      rendersHost: false
    });
    // The host exists only after the screen's first commit, which must render it.
    expect(resolveLayerHost({ inherited: null, own: null })).toEqual({
      host: null,
      rendersHost: true
    });
    expect(resolveLayerHost({ inherited: null, own: "own" }).host).toBe("own");
    // Mounted together, the inner screen has rendered its own by the time the
    // outer one shares its host.
    expect(resolveLayerHost({ inherited: "outer", own: "own" })).toEqual({
      host: "outer",
      rendersHost: false
    });
  });

  it("holds an overlay from the first slot until the slot leaves", () => {
    const slots = createLayerSlotRegistry();

    expect(slots.register(document.createElement("div"))).toBe(true);
    expect(slots.register(null)).toBe(false);
  });
});
