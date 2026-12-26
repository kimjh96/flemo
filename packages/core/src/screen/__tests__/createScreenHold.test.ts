import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ANIM_HOLD } from "@dom/attributes";

import createScreenHold, {
  completeAnimRelease,
  startAnimRelease,
  type AnimRelease,
  type ScreenHoldInput
} from "@screen/createScreenHold";

const PUSH = "PUSHING:cupertino";
const POP = "POPPING:cupertino";

// Plays the binding's part: it keeps the rendered state, and renders again when
// a render hands back a new one.
const mountHold = (first: Pick<ScreenHoldInput, "holdKey" | "isFrozen">) => {
  const hold = createScreenHold(first);
  let release: AnimRelease = startAnimRelease(first.holdKey);
  const render = (input: Partial<ScreenHoldInput> & Pick<ScreenHoldInput, "holdKey">) => {
    const pass = () =>
      hold.render({
        release,
        isFrozen: false,
        isActive: true,
        status: "PUSHING",
        partnerSurface: undefined,
        ...input
      });
    let result = pass();
    if (result.release !== release) {
      release = result.release;
      result = pass();
    }
    return result;
  };
  const complete = (key: string) => {
    release = completeAnimRelease(release, key);
  };
  return { hold, render, complete };
};

describe("createScreenHold", () => {
  // Touch WebKit is where an entering screen parks OVER its cover, the one park
  // that outlives the release.
  beforeEach(() => {
    vi.stubGlobal("navigator", { maxTouchPoints: 5, platform: "", userAgent: "" });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("stays released through a render that lands before the binding's state follows", () => {
    const { hold, render } = mountHold({ holdKey: PUSH, isFrozen: false });
    expect(render({ holdKey: PUSH }).held).toBe(true);

    hold.markReleased(PUSH);

    expect(render({ holdKey: PUSH })).toMatchObject({
      held: false,
      attribute: ANIM_HOLD.RELEASED
    });
  });

  it("holds the next transition again when it has the same key as a released one", () => {
    const { hold, render, complete } = mountHold({ holdKey: PUSH, isFrozen: false });
    render({ holdKey: PUSH });
    hold.markReleased(PUSH);
    complete(PUSH);
    render({ holdKey: null });

    expect(render({ holdKey: PUSH }).held).toBe(true);
  });

  it("ignores a release that arrives after the next hold began", () => {
    const { render, complete } = mountHold({ holdKey: PUSH, isFrozen: false });
    render({ holdKey: PUSH });
    render({ holdKey: POP, status: "POPPING" });

    complete(PUSH);

    expect(render({ holdKey: POP, status: "POPPING" }).held).toBe(true);
  });

  it("keeps the park head past the release, and drops it for the next hold", () => {
    const { render, complete } = mountHold({ holdKey: PUSH, isFrozen: false });
    expect(render({ holdKey: PUSH, partnerSurface: { opaqueBackground: true } })).toMatchObject({
      attribute: ANIM_HOLD.PARK_OVER,
      parkHead: true
    });

    complete(PUSH);
    expect(render({ holdKey: PUSH, partnerSurface: { opaqueBackground: true } })).toMatchObject({
      attribute: ANIM_HOLD.RELEASED,
      parkHead: true
    });

    // Same key, but this cover is not known to be opaque.
    render({ holdKey: null });
    expect(render({ holdKey: PUSH }).parkHead).toBe(false);
  });

  it("waits for decodes only on a screen that was frozen when the hold began", () => {
    const { hold, render } = mountHold({ holdKey: null, isFrozen: true });
    render({ holdKey: null, isFrozen: true });
    render({ holdKey: POP, status: "POPPING", isActive: false });
    expect(hold.needsDecodeWait()).toBe(true);

    render({ holdKey: null });
    render({ holdKey: PUSH });
    expect(hold.needsDecodeWait()).toBe(false);
  });

  it("waits for decodes on a screen that mounts frozen and already holding", () => {
    const { hold, render } = mountHold({ holdKey: POP, isFrozen: true });
    render({ holdKey: POP, isFrozen: true, status: "POPPING" });

    expect(hold.needsDecodeWait()).toBe(true);
  });

  it("counts a screen as mounting until it has rested once", () => {
    const { render } = mountHold({ holdKey: PUSH, isFrozen: false });
    expect(render({ holdKey: PUSH }).mounting).toBe(true);
    render({ holdKey: null });

    expect(render({ holdKey: PUSH }).mounting).toBe(false);
  });
});
