import { afterEach, describe, expect, it, vi } from "vitest";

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

  it("continues a released swipe's settle on the decorator that replaces it", () => {
    const LENGTH_MS = 500;
    const REACHED_MS = 200;
    const path = [
      { offset: 0, computedOffset: 0, opacity: "0.8", backgroundColor: "black" },
      { offset: 1, computedOffset: 1, opacity: "0.1", backgroundColor: "black" }
    ];
    const animation = (own: object) => ({
      playState: "running",
      currentTime: REACHED_MS,
      effect: {
        getKeyframes: () => path,
        getTiming: () => ({ delay: 0, duration: LENGTH_MS, easing: "ease-out", fill: "none" })
      },
      ...own
    });
    const replaced = Object.assign(document.createElement("div"), {
      // The drag's held animation and a CSS animation have owners of their own:
      // the drag stages the new element again, and the clock transfer seeks it.
      getAnimations: () => [
        animation({ playState: "paused" }),
        animation({ animationName: "dim" }),
        animation({})
      ]
    });
    const animate = vi.fn();
    const arrived = Object.assign(document.createElement("div"), { animate });
    const slots = createLayerSlotRegistry(
      () => {},
      { current: null },
      () => {}
    );
    slots.attachDecorator(replaced);

    slots.register(document.createElement("div"));
    slots.attachDecorator(null);
    slots.attachDecorator(arrived);

    expect(animate.mock.calls).toEqual([
      [path, { delay: -REACHED_MS, duration: LENGTH_MS, easing: "ease-out", fill: "backwards" }]
    ]);
    expect(arrived.style.opacity).toBe("0.1");
    expect(arrived.style.backgroundColor).toBe("black");
  });
});
