import { describe, expect, it, vi } from "vitest";

import {
  commitSharedBarHeight,
  measuredBarMetadata,
  nextBarMeasurement,
  reservedBarHeight,
  sharedBarKey
} from "@screen/sharedBarHeight";
import createScreenStore from "@screen/store";

const measure = (id: string | number, height: number) => ({ key: sharedBarKey({ id }), height });

describe("reservedBarHeight", () => {
  it("prefers the bar's own measurement over its partner's", () => {
    expect(reservedBarHeight({ id: "tabs" }, measure("tabs", 56), { id: "tabs", height: 80 })).toBe(
      56
    );
  });

  it("reserves nothing when the matching partner has not been measured either", () => {
    expect(reservedBarHeight({ id: "tabs" }, { key: null, height: 0 }, { id: "tabs" })).toBe(0);
  });

  it("reserves nothing on a screen without the bar, whatever its partner has", () => {
    expect(reservedBarHeight(undefined, { key: null, height: 0 }, { id: "tabs", height: 56 })).toBe(
      0
    );
  });

  it("does not take the height of a bar whose id only prints the same", () => {
    expect(reservedBarHeight({ id: 1 }, measure("1", 56), undefined)).toBe(0);
  });
});

describe("measuredBarMetadata", () => {
  it("registers a replaced bar without the previous bar's height", () => {
    expect(measuredBarMetadata({ id: "tabs" }, measure("tabs", 56))).toEqual({
      id: "tabs",
      height: 56
    });
    expect(measuredBarMetadata({ id: "player" }, measure("tabs", 56))).toEqual({
      id: "player",
      height: undefined
    });
  });

  it("registers nothing for a screen without the bar", () => {
    expect(measuredBarMetadata(undefined, measure("tabs", 56))).toBeUndefined();
  });
});

describe("nextBarMeasurement", () => {
  it("returns the current object for an unchanged height, so nothing renders again", () => {
    const current = measure("tabs", 56);

    expect(nextBarMeasurement(current, measure("tabs", 56))).toBe(current);
    expect(nextBarMeasurement(current, measure("tabs", 80)).height).toBe(80);
    expect(nextBarMeasurement(current, measure("player", 56)).key).toBe(
      sharedBarKey({ id: "player" })
    );
  });
});

describe("commitSharedBarHeight", () => {
  const setup = () => {
    const store = createScreenStore();
    store
      .getState()
      .registerSharedBars(
        "home",
        { topBar: false, bottomBar: true },
        { bottomBar: { id: "tabs", height: 56 } }
      );
    const spacer = document.createElement("div");
    const record = vi.fn();
    const commit = (height: number, target: HTMLElement | null = spacer) =>
      commitSharedBarHeight({
        store,
        screenId: "home",
        position: "bottomBar",
        ...measure("tabs", height),
        spacer: target,
        record
      });
    const stored = () => store.getState().sharedBarMetadata.home?.bottomBar?.height;
    return { spacer, record, commit, stored };
  };

  it("resizes the spacer without waiting for the binding to render", () => {
    const { spacer, record, commit, stored } = setup();

    commit(80);

    expect(spacer.style.minHeight).toBe("80px");
    expect(record).toHaveBeenCalledWith(measure("tabs", 80));
    expect(stored()).toBe(80);
  });

  it("keeps the last height when a frozen screen measures 0", () => {
    const { spacer, record, commit, stored } = setup();

    commit(0);

    expect(spacer.style.minHeight).toBe("");
    expect(record).not.toHaveBeenCalled();
    expect(stored()).toBe(56);
  });

  it("still stores a height when the spacer is not in the document", () => {
    const { commit, stored } = setup();

    commit(80, null);

    expect(stored()).toBe(80);
  });
});
