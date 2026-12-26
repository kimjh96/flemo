import { beforeEach, describe, expect, it, vi } from "vitest";

import createTransitionStore, { type TransitionStoreApi } from "@transition/store";

let store: TransitionStoreApi;

describe("createTransitionStore", () => {
  beforeEach(() => {
    store = createTransitionStore();
  });

  it("defaults the transition name to `cupertino`", () => {
    expect(store.getState().defaultTransitionName).toBe("cupertino");
  });

  it("accepts a seeded default transition name", () => {
    expect(createTransitionStore("material").getState().defaultTransitionName).toBe("material");
  });

  it("setDefaultTransitionName updates the active default", () => {
    store.getState().setDefaultTransitionName("material");
    expect(store.getState().defaultTransitionName).toBe("material");

    store.getState().setDefaultTransitionName("none");
    expect(store.getState().defaultTransitionName).toBe("none");
  });

  it("does not notify when the default it is given is the current one", () => {
    const onChange = vi.fn();
    store.subscribe(onChange);

    store.getState().setDefaultTransitionName("cupertino");
    expect(onChange).not.toHaveBeenCalled();

    store.getState().setDefaultTransitionName("material");
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
