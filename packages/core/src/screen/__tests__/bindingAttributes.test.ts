import { describe, expect, it } from "vitest";

import { compileTransitionStyles } from "@transition/compileTransitionStyles";
import cupertino from "@transition/cupertino";

import {
  ACTIVE_ATTR,
  ANIM_HOLD_ATTR,
  BAR_ID_ATTR,
  BAR_ID_TYPE_ATTR,
  BAR_RIDING_ATTR,
  LAYER_OWNER_ATTR,
  LAYER_SLOT_ATTR,
  PARK_HEAD_ATTR,
  ROUTER_ATTR,
  STATUS_ATTR,
  TRANSITION_ATTR
} from "@dom/attributes";

import {
  decoratorAttributes,
  layerHostAttributes,
  layerSlotAttributes,
  morphAttributes,
  morphOwnership,
  partAttributes,
  screenAttributes,
  sharedBarAttributes,
  sharedBarSpacerAttributes,
  type BindingAttributes
} from "@screen/bindingAttributes";

const pushing = {
  transitionName: "cupertino",
  status: "PUSHING",
  isActive: true,
  animHold: "false"
} as const;

const render = (attributes: BindingAttributes) => {
  const element = document.createElement("div");
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined) element.setAttribute(name, value);
  }
  return element;
};

/** Selectors of the compiled rules that would start an animation on the element. */
const animatedBy = (element: HTMLElement) => {
  const style = document.createElement("style");
  style.textContent = compileTransitionStyles([cupertino], []);
  document.head.append(style);
  const rules = Array.from(style.sheet!.cssRules);
  style.remove();
  return rules.filter(
    (rule): rule is CSSStyleRule =>
      rule instanceof CSSStyleRule &&
      rule.cssText.includes("animation") &&
      element.matches(rule.selectorText)
  );
};

describe("bindingAttributes", () => {
  it("gives a screen what the compiled rules select on", () => {
    const attributes = screenAttributes({
      ...pushing,
      id: "a",
      routerId: "r",
      parkHead: false
    });

    expect(animatedBy(render(attributes)).length).toBeGreaterThan(0);
    // An element that lost its status is the silent failure this set prevents.
    expect(animatedBy(render({ ...attributes, [STATUS_ATTR]: undefined }))).toHaveLength(0);
  });

  it("leaves the park-head marker off unless granted, since its rule selects on presence", () => {
    const base = { ...pushing, id: "a", routerId: undefined };

    expect(
      render(screenAttributes({ ...base, parkHead: false })).hasAttribute(PARK_HEAD_ATTR)
    ).toBe(false);
    expect(render(screenAttributes({ ...base, parkHead: true })).getAttribute(PARK_HEAD_ATTR)).toBe(
      "true"
    );
  });

  it("tells a numeric bar id from the same text, and marks an anonymous bar with neither", () => {
    const bar = (id: string | number | undefined) =>
      render(sharedBarAttributes({ ...pushing, slot: "nav", id, routerId: "r", riding: false }));

    expect(bar(1).getAttribute(BAR_ID_ATTR)).toBe(bar("1").getAttribute(BAR_ID_ATTR));
    expect(bar(1).getAttribute(BAR_ID_TYPE_ATTR)).not.toBe(bar("1").getAttribute(BAR_ID_TYPE_ATTR));
    expect(bar(undefined).hasAttribute(BAR_ID_ATTR)).toBe(false);
    expect(bar(undefined).hasAttribute(BAR_ID_TYPE_ATTR)).toBe(false);
    // The bar rules match "false" too, so a bar at rest must still say so.
    expect(bar(1).getAttribute(BAR_RIDING_ATTR)).toBe("false");
  });

  it("moves an overlay once: on the host, or on the slot in another screen's host", () => {
    const slot = (ownerRendersHost: boolean) =>
      render(layerSlotAttributes({ ...pushing, ownerId: "a", routerId: "r", ownerRendersHost }));

    expect(render(layerHostAttributes(pushing)).getAttribute(STATUS_ATTR)).toBe("PUSHING");
    expect(slot(true).hasAttribute(STATUS_ATTR)).toBe(false);
    expect(slot(true).hasAttribute(ANIM_HOLD_ATTR)).toBe(false);
    expect(slot(false).getAttribute(STATUS_ATTR)).toBe("PUSHING");
    // The engine finds the slot by its owner in both cases.
    expect(slot(true).hasAttribute(LAYER_SLOT_ATTR)).toBe(true);
    expect(slot(true).getAttribute(LAYER_OWNER_ATTR)).toBe("a");
  });

  it("names a morph's screen, and nothing for a morph outside every screen", () => {
    const inside = render(
      morphAttributes({
        name: "card",
        insideScreen: true,
        transitionName: "cupertino",
        routerId: "r"
      })
    );
    // The nearest Router still answers for a morph outside every screen.
    const outside = render(
      morphAttributes({
        name: undefined,
        insideScreen: false,
        transitionName: "cupertino",
        routerId: "r"
      })
    );

    expect(inside.getAttribute(TRANSITION_ATTR)).toBe("cupertino");
    expect(inside.getAttribute(ROUTER_ATTR)).toBe("r");
    expect(outside.hasAttribute(TRANSITION_ATTR)).toBe(false);
    expect(outside.hasAttribute(ROUTER_ATTR)).toBe(false);
  });

  it("gives a morph its screen's side of the transition only inside a screen", () => {
    const covered = { status: "PUSHING", isActive: false } as const;

    expect(morphOwnership({ insideScreen: true, ...covered })).toEqual({
      status: "PUSHING",
      active: false
    });
    expect(morphOwnership({ insideScreen: false, ...covered })).toBeNull();
  });

  it("mirrors the screen's status and active state on its parts and decorator", () => {
    const covered = { transitionName: "cupertino", status: "POPPING", isActive: false } as const;

    for (const attributes of [
      partAttributes({ ...covered, name: "title", routerId: "r" }),
      decoratorAttributes({ ...covered, name: "overlay", ownerId: "a", routerId: "r" })
    ]) {
      expect(attributes).toMatchObject({
        [TRANSITION_ATTR]: "cupertino",
        [STATUS_ATTR]: "POPPING",
        [ACTIVE_ATTR]: "false"
      });
    }
  });

  it("tells the two bars' spacers apart", () => {
    expect(sharedBarSpacerAttributes("app")).not.toEqual(sharedBarSpacerAttributes("nav"));
  });
});
