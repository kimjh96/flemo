import { describe, expect, it } from "vitest";

import resolveScreenLayout, { type ScreenLayoutInput } from "@screen/resolveScreenLayout";
import { BROWSER_VIEWPORT, CONTAINED_VIEWPORT } from "@screen/screenViewport";

// observeViewportScrollHeight reports what the keyboard took from the viewport.
const KEYBOARD_CLOSED = 0;
const KEYBOARD_OPEN = 300;

const layout = (input: Partial<ScreenLayoutInput> = {}) =>
  resolveScreenLayout({
    viewport: BROWSER_VIEWPORT,
    viewportScrollHeight: KEYBOARD_CLOSED,
    statusBarHeight: "44px",
    systemNavigationBarHeight: "34px",
    ...input
  });

describe("resolveScreenLayout", () => {
  it("fixes a screen to the browser viewport, and holds one inside a region", () => {
    expect(layout().position).toBe("fixed");
    expect(layout({ viewport: CONTAINED_VIEWPORT }).position).toBe("absolute");
  });

  it("gives a screen that names no color an opaque one", () => {
    expect(layout().backgroundColor).toBe("white");
    expect(layout({ backgroundColor: "transparent" }).backgroundColor).toBe("transparent");
  });

  it("scrolls the content by default, and otherwise the whole screen", () => {
    expect(layout()).toMatchObject({ contentOverflowY: "auto", screenOverflowY: undefined });
    expect(layout({ contentScrollable: false })).toMatchObject({
      contentOverflowY: undefined,
      screenOverflowY: "auto"
    });
  });

  it("reserves each system area and puts the shared bar past it, unless it is hidden", () => {
    expect(layout()).toMatchObject({
      reservedStatusBarHeight: "44px",
      sharedTopBarTop: "44px",
      reservedSystemNavigationBarHeight: "34px",
      sharedBottomBarBottom: "34px"
    });
    expect(layout({ hideStatusBar: true })).toMatchObject({
      reservedStatusBarHeight: undefined,
      sharedTopBarTop: 0,
      reservedSystemNavigationBarHeight: "34px"
    });
    expect(layout({ hideSystemNavigationBar: true })).toMatchObject({
      reservedStatusBarHeight: "44px",
      reservedSystemNavigationBarHeight: undefined,
      sharedBottomBarBottom: 0
    });
  });

  it("puts the shared bottom bar at the bottom when no height is given", () => {
    expect(layout({ systemNavigationBarHeight: undefined })).toMatchObject({
      reservedSystemNavigationBarHeight: undefined,
      sharedBottomBarBottom: 0
    });
  });

  it("takes the bottom edge away while the keyboard covers it", () => {
    expect(layout().bottomDisplay).toBeUndefined();
    expect(layout({ viewportScrollHeight: KEYBOARD_OPEN }).bottomDisplay).toBe("none");
  });
});
