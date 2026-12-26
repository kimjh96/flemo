import { afterEach, describe, expect, it } from "vitest";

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

  it("holds an overlay from the first slot until the last one leaves", () => {
    let hasLayerSlot = false;
    const slots = createLayerSlotRegistry(
      (next) => {
        hasLayerSlot = next;
      },
      { current: null },
      () => {}
    );

    const removeSheet = slots.register(document.createElement("div"));
    const removeDialog = slots.register(document.createElement("div"));
    expect(hasLayerSlot).toBe(true);
    removeDialog();
    expect(hasLayerSlot).toBe(true);
    removeSheet();
    expect(hasLayerSlot).toBe(false);
  });

  describe("a decorator that is animating", () => {
    afterEach(() => {
      Reflect.deleteProperty(document, "getAnimations");
    });

    const REACHED_MS = 400;

    // jsdom runs no CSS animations, so each element's one is stood in for. A new
    // element's animation starts from zero, as in a browser.
    function setup() {
      const animate = (currentTime: number) => {
        const element = document.createElement("div");
        return {
          element,
          animation: { animationName: "dim", currentTime, effect: { target: element } }
        };
      };
      const replaced = animate(REACHED_MS);
      const arrived = animate(0);
      Object.assign(document, {
        getAnimations: () => [replaced.animation, arrived.animation]
      });
      const slots = createLayerSlotRegistry(
        () => {},
        { current: null },
        () => {}
      );
      slots.attachDecorator(replaced.element);
      const replace = () => {
        slots.attachDecorator(null);
        slots.attachDecorator(arrived.element);
        return arrived.animation.currentTime;
      };
      return { slots, replace };
    }

    it("hands its progress to the element that replaces it for the first slot", () => {
      const { slots, replace } = setup();
      slots.register(document.createElement("div"));
      expect(replace()).toBe(REACHED_MS);
    });

    it("does not hand an old clock to a decorator that mounts later", async () => {
      // A hidden screen's slots leave while its decorator stays for the next
      // transition, whose dim has to start from its own beginning.
      const { slots, replace } = setup();
      slots.register(document.createElement("div"));
      await Promise.resolve();
      expect(replace()).toBe(0);
    });
  });
});
