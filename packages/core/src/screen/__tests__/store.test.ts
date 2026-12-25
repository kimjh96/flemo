import { beforeEach, describe, expect, it, vi } from "vitest";

import createScreenStore, { type ScreenStoreApi } from "@screen/store";

let useScreenStore: ScreenStoreApi;

const reset = () => {
  useScreenStore = createScreenStore();
};

describe("createScreenStore: shared bar registry", () => {
  beforeEach(reset);

  it("registers a screen's shared bar presence", () => {
    useScreenStore.getState().registerSharedBars("a", { topBar: true, bottomBar: false });

    expect(useScreenStore.getState().sharedBars).toEqual({
      a: { topBar: true, bottomBar: false }
    });
    expect(useScreenStore.getState().sharedBarMetadata).toEqual({
      a: { topBar: {}, bottomBar: undefined }
    });
  });

  it("ignores zero measurements so a frozen bar cannot collapse its cached height", () => {
    const { registerSharedBars, updateSharedBarHeight } = useScreenStore.getState();
    registerSharedBars(
      "a",
      { topBar: true, bottomBar: false },
      { topBar: { id: "header", height: 106 } }
    );
    updateSharedBarHeight("a", "topBar", 0);
    expect(useScreenStore.getState().sharedBarMetadata.a?.topBar?.height).toBe(106);
  });

  it("preserves measured heights and does not notify when the same bars re-register", () => {
    const { registerSharedBars, updateSharedBarHeight } = useScreenStore.getState();
    registerSharedBars(
      "builder",
      { topBar: true, bottomBar: true },
      {
        topBar: { id: "builder-header" },
        bottomBar: { id: "builder-actions" }
      }
    );
    updateSharedBarHeight("builder", "topBar", 106);
    updateSharedBarHeight("builder", "bottomBar", 81);
    const before = useScreenStore.getState();
    const listener = vi.fn();
    const unsubscribe = useScreenStore.subscribe(listener);

    registerSharedBars(
      "builder",
      { topBar: true, bottomBar: true },
      {
        topBar: { id: "builder-header" },
        bottomBar: { id: "builder-actions" }
      }
    );

    expect(useScreenStore.getState()).toBe(before);
    expect(useScreenStore.getState().sharedBarMetadata.builder).toEqual({
      topBar: { id: "builder-header", height: 106 },
      bottomBar: { id: "builder-actions", height: 81 }
    });
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it("drops a cached height when the bar identity changes", () => {
    const { registerSharedBars, updateSharedBarHeight } = useScreenStore.getState();
    registerSharedBars(
      "builder",
      { topBar: true, bottomBar: true },
      {
        topBar: { id: "old-header" },
        bottomBar: { id: "builder-actions" }
      }
    );
    updateSharedBarHeight("builder", "topBar", 106);
    updateSharedBarHeight("builder", "bottomBar", 81);

    registerSharedBars(
      "builder",
      { topBar: true, bottomBar: true },
      {
        topBar: { id: "new-header" },
        bottomBar: { id: "builder-actions" }
      }
    );

    expect(useScreenStore.getState().sharedBarMetadata.builder).toEqual({
      topBar: { id: "new-header" },
      bottomBar: { id: "builder-actions", height: 81 }
    });
  });

  it("removes an entry on unregister without touching others", () => {
    const { registerSharedBars, unregisterSharedBars } = useScreenStore.getState();

    registerSharedBars("a", { topBar: true, bottomBar: true });
    registerSharedBars("b", { topBar: false, bottomBar: true });
    unregisterSharedBars("a");

    expect(useScreenStore.getState().sharedBars).toEqual({
      b: { topBar: false, bottomBar: true }
    });
    expect(useScreenStore.getState().sharedBarMetadata).toEqual({
      b: { topBar: undefined, bottomBar: {} }
    });
  });

  it("re-registering the same id overwrites the previous presence", () => {
    const { registerSharedBars } = useScreenStore.getState();
    registerSharedBars("a", { topBar: true, bottomBar: false });
    registerSharedBars("a", { topBar: false, bottomBar: true });
    expect(useScreenStore.getState().sharedBars.a).toEqual({
      topBar: false,
      bottomBar: true
    });
  });
});

describe("createScreenStore: transition statuses", () => {
  beforeEach(reset);

  it("holds the drag and the replace status apart", () => {
    // The engine's suites stub both setters, so only this sees the real ones.
    const { setDragStatus, setReplaceTransitionStatus } = useScreenStore.getState();
    const statuses = () => {
      const { dragStatus, replaceTransitionStatus } = useScreenStore.getState();
      return [dragStatus, replaceTransitionStatus];
    };

    expect(statuses()).toEqual(["IDLE", "IDLE"]);

    setDragStatus("PENDING");
    expect(statuses()).toEqual(["PENDING", "IDLE"]);

    setReplaceTransitionStatus("PENDING");
    setDragStatus("IDLE");
    expect(statuses()).toEqual(["IDLE", "PENDING"]);
  });
});
