import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import createTransition from "@transition/createTransition";

import { ANIM_HOLD, ANIM_HOLD_ATTR } from "@dom/attributes";

import releaseAnimHold, { type ReleaseAnimHoldInput } from "@screen/releaseAnimHold";

// WebKit exposes no userAgentData; touch points and the platform string are what
// tell its sessions apart. "Win32" stands for a desktop non-Blink engine that is
// not Safari.
const useWebKit = ({ touch, platform }: { touch: boolean; platform: string }) =>
  vi.stubGlobal("navigator", { maxTouchPoints: touch ? 5 : 0, platform, userAgent: "" });

const pose = { value: {}, options: { duration: 0.1 } };
const transition = createTransition({
  name: "release-order" as never,
  initial: {},
  idle: pose,
  enter: pose,
  enterBack: pose,
  exit: pose,
  exitBack: pose
});

describe("releaseAnimHold", () => {
  let steps: string[];
  let frames: FrameRequestCallback[];

  const part = (name: string, hold: string | null = ANIM_HOLD.HELD) => {
    const element = document.createElement("div");
    if (hold !== null) element.setAttribute(ANIM_HOLD_ATTR, hold);
    document.body.append(element);
    const setAttribute = element.setAttribute.bind(element);
    element.setAttribute = (attribute, value) => {
      steps.push(`${name}=${value}`);
      setAttribute(attribute, value);
    };
    return element;
  };

  const release = (overrides: Partial<ReleaseAnimHoldInput> = {}) => {
    const container = document.createElement("div");
    // Where a park-under leaves it: one below the screen it is about to cover.
    container.style.zIndex = "1";
    const elements = {
      scope: part("scope"),
      sharedTopBar: part("topBar"),
      sharedBottomBar: part("bottomBar"),
      decorator: part("decorator"),
      container
    };
    releaseAnimHold({
      elements,
      transition,
      containerZIndex: 3,
      markReleased: () => steps.push(`marked at z-index ${container.style.zIndex}`),
      reconcile: () => steps.push("reconciled"),
      commitSync: (update) => {
        steps.push("commit");
        update();
      },
      ...overrides
    });
    return container;
  };

  const flip = [
    "scope=false",
    "topBar=false",
    "bottomBar=false",
    "decorator=false",
    "marked at z-index 3"
  ];

  beforeEach(() => {
    steps = [];
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
      frames.push(callback)
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it("releases the DOM first on desktop Safari and commits in the same task", () => {
    useWebKit({ touch: false, platform: "MacIntel" });
    release();
    expect(steps).toEqual([...flip, "commit", "reconciled"]);
  });

  it("leaves the commit to the next frame on touch WebKit", () => {
    useWebKit({ touch: true, platform: "iPhone" });
    release();
    expect(steps).toEqual(flip);
    frames.forEach((callback) => callback(0));
    expect(steps).toEqual([...flip, "reconciled"]);
  });

  it("lets the commit be the release where the DOM is not written directly", () => {
    useWebKit({ touch: false, platform: "Win32" });
    const container = release();
    expect(steps).toEqual(["commit", "reconciled"]);
    expect(container.style.zIndex).toBe("1");
  });

  it('writes the DOM for a transition that authored driver: "native"', () => {
    useWebKit({ touch: false, platform: "Win32" });
    release({ transition: { ...transition, driver: "native" } });
    expect(steps).toEqual([...flip, "commit", "reconciled"]);
  });

  it("skips parts that are missing, detached or carry no hold", () => {
    useWebKit({ touch: false, platform: "MacIntel" });
    const detached = part("detached");
    detached.remove();
    release({
      elements: {
        scope: part("scope"),
        sharedTopBar: detached,
        sharedBottomBar: part("bare", null),
        decorator: null,
        container: null
      },
      markReleased: () => steps.push("marked")
    });
    expect(steps).toEqual(["scope=false", "marked", "commit", "reconciled"]);
  });
});
