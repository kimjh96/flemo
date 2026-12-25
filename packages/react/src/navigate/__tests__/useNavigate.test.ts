import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TaskManager } from "@flemo/core";

import useNavigate from "@navigate/useNavigate";

import { createTestStores, storesWrapper } from "@stores/__tests__/testUtils";

import type { FlemoStores } from "@stores/StoreContext";

declare module "@Route" {
  interface RegisterRoute {
    "/": Record<string, never>;
    "/a": Record<string, never>;
    "/b": Record<string, never>;
    "/c": Record<string, never>;
    "/c-prime": Record<string, never>;
    "/album/:id": { id: string };
  }
}

// Each useNavigate call lives inside `TaskManager.addTask({ control: { manual:
// true } })`. The task pauses in MANUAL_PENDING until something calls
// resolveTask. ScreenMotion does that from `animationend` at runtime. In
// jsdom there's no animation, so a background sweeper repeatedly calls
// `resolveAllPending` to unblock each push/replace/pop in order.
const startManualGateSweeper = () => {
  let sweeping = true;
  const sweeper = (async () => {
    while (sweeping) {
      await new Promise((r) => setTimeout(r, 8));
      await TaskManager.resolveAllPending();
    }
  })();
  return async () => {
    sweeping = false;
    await sweeper;
  };
};

let stores: FlemoStores;
let wrapper: ReturnType<typeof storesWrapper>;

const resetStores = () => {
  // Fresh request-scoped stores per test, provided to the hook via `wrapper`.
  stores = createTestStores();
  wrapper = storesWrapper(stores);
  // Bring window.history back to a known origin so pushState/back don't
  // confuse subsequent tests.
  while (window.history.length > 1) {
    // jsdom can't actually trim history; navigate to the same path so the
    // pushState state object is reset.
    break;
  }
  window.history.replaceState(null, "", "/");
};

describe("useNavigate: push", () => {
  let stopSweeper: () => Promise<void>;
  beforeEach(() => {
    resetStores();
    stopSweeper = startManualGateSweeper();
  });
  afterEach(async () => {
    await stopSweeper();
  });

  it("adds a history entry, sets COMPLETED, and reflects the pathname in window.location", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");

    const { index, histories } = stores.history.getState();
    expect(index).toBe(0);
    expect(histories.length).toBe(1);
    expect(histories[0]!.pathname).toBe("/a");
    expect(stores.navigate.getState().status).toBe("COMPLETED");
    expect(window.location.pathname).toBe("/a");
  });
});

describe("useNavigate: replace", () => {
  let stopSweeper: () => Promise<void>;
  beforeEach(() => {
    resetStores();
    stopSweeper = startManualGateSweeper();
  });
  afterEach(async () => {
    await stopSweeper();
  });

  it("swaps the current entry: push /a then replace /b leaves [/b] at index 0", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");
    await result.current.replace("/b");

    const { index, histories } = stores.history.getState();
    expect(index).toBe(0);
    expect(histories.map((h) => h.pathname)).toEqual(["/b"]);
    expect(stores.navigate.getState().status).toBe("COMPLETED");
    expect(window.location.pathname).toBe("/b");
  });
});

describe("useNavigate: pop", () => {
  let stopSweeper: () => Promise<void>;
  beforeEach(() => {
    resetStores();
    stopSweeper = startManualGateSweeper();
  });
  afterEach(async () => {
    await stopSweeper();
  });

  it("removes the top entry and decrements the index", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");
    await result.current.push("/b");
    await result.current.pop();

    const { index, histories } = stores.history.getState();
    expect(index).toBe(0);
    expect(histories.map((h) => h.pathname)).toEqual(["/a"]);
    expect(stores.navigate.getState().status).toBe("COMPLETED");
  });

  it("pop({ skip: 2 }) skips one screen, landing two entries back in one transition", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");
    await result.current.push("/b");
    await result.current.push("/c");
    await result.current.push("/c-prime"); // [a, b, c, c-prime] idx=3
    await result.current.pop({ skip: 2 });

    const { index, histories } = stores.history.getState();
    expect(index).toBe(1);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/b"]);
    expect(stores.navigate.getState().status).toBe("COMPLETED");
  });
});

describe("useNavigate: pop({ until })", () => {
  let stopSweeper: () => Promise<void>;
  beforeEach(() => {
    resetStores();
    stopSweeper = startManualGateSweeper();
  });
  afterEach(async () => {
    await stopSweeper();
  });

  it("resolves to the closest match when several screens share the pattern", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/album/:id", { id: "1" });
    await result.current.push("/album/:id", { id: "2" });
    await result.current.push("/c"); // [album/1, album/2, c] idx=2

    await result.current.pop({ until: "/album/:id" });

    // The nearer album (/album/2) wins, not the deeper /album/1.
    const { index, histories } = stores.history.getState();
    expect(index).toBe(1);
    expect(histories.map((h) => h.pathname)).toEqual(["/album/1", "/album/2"]);
  });

  it("never targets the current top, even if it matches the pattern", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/album/:id", { id: "1" });
    await result.current.push("/b");
    await result.current.push("/album/:id", { id: "2" }); // top is also an album

    await result.current.pop({ until: "/album/:id" });

    // Skips the top album and lands on the deeper /album/1.
    const { index, histories } = stores.history.getState();
    expect(index).toBe(0);
    expect(histories.map((h) => h.pathname)).toEqual(["/album/1"]);
  });
});

describe("useNavigate: pop({ transitionName })", () => {
  let stopSweeper: () => Promise<void>;
  beforeEach(() => {
    resetStores();
    stopSweeper = startManualGateSweeper();
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await stopSweeper();
  });

  it("relabels the leaving top's transition before the pop, then lands correctly", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");
    await result.current.push("/b");
    await result.current.push("/c");
    await result.current.push("/c-prime"); // [a, b, c, c-prime] idx=3

    const setSpy = vi.spyOn(stores.history.getState(), "setTransitionName");
    await result.current.pop({ until: "/a", transitionName: "material" });

    // The override is stamped on the current top (idx 3, the leaving screen)
    // in the same block that flips to POPPING, so the back animation uses it
    // from the first frame instead of the leaving screen's own transition.
    expect(setSpy).toHaveBeenCalledWith(3, "material");

    const { index, histories } = stores.history.getState();
    expect(index).toBe(0);
    expect(histories.map((h) => h.pathname)).toEqual(["/a"]);
  });

  it("a plain pop (no transitionName) never relabels", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");
    await result.current.push("/b");

    const setSpy = vi.spyOn(stores.history.getState(), "setTransitionName");
    await result.current.pop();

    expect(setSpy).not.toHaveBeenCalled();
  });
});

describe("useNavigate: replace collapse", () => {
  let stopSweeper: () => Promise<void>;
  beforeEach(() => {
    resetStores();
    stopSweeper = startManualGateSweeper();
  });
  afterEach(async () => {
    await stopSweeper();
  });

  it("replace({ skip: 1 }) replaces the top plus one screen below it", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");
    await result.current.push("/b");
    await result.current.push("/c");
    await result.current.push("/c-prime"); // [a, b, c, c-prime] idx=3

    await result.current.replace("/album/:id", { id: "9" }, { skip: 1 });

    // reaches 1 below the top (c); c + c-prime collapse into the new album.
    const { index, histories } = stores.history.getState();
    expect(index).toBe(2);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/b", "/album/9"]);
    expect(stores.navigate.getState().status).toBe("COMPLETED");
  });

  it("clamps to the root, replacing the whole stack", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");
    await result.current.push("/b");
    await result.current.push("/c"); // [a, b, c] idx=2

    await result.current.replace("/album/:id", { id: "9" }, { skip: 99 });

    const { index, histories } = stores.history.getState();
    expect(index).toBe(0);
    expect(histories.map((h) => h.pathname)).toEqual(["/album/9"]);
  });

  it("replace({ until }) collapses down to and including the nearest match", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");
    await result.current.push("/album/:id", { id: "1" });
    await result.current.push("/b");
    await result.current.push("/c"); // [a, album/1, b, c] idx=3

    await result.current.replace("/c-prime", {}, { until: "/album/:id" });

    // album/1 (the match) and everything above it collapse into /c-prime.
    const { index, histories } = stores.history.getState();
    expect(index).toBe(1);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/c-prime"]);
  });

  it("is a no-op when `until` matches nothing", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");
    await result.current.push("/b"); // [a, b] idx=1

    await result.current.replace("/c", {}, { until: "/album/:id" });

    const { index, histories } = stores.history.getState();
    expect(index).toBe(1);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/b"]);
  });
});

describe("useNavigate: push collapse", () => {
  let stopSweeper: () => Promise<void>;
  beforeEach(() => {
    resetStores();
    stopSweeper = startManualGateSweeper();
  });
  afterEach(async () => {
    await stopSweeper();
  });

  it("push({ skip }) removes the top N screens, then stacks the new one", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await result.current.push("/a");
    await result.current.push("/b");
    await result.current.push("/c");
    await result.current.push("/c-prime"); // [a, b, c, c-prime] idx=3

    await result.current.push("/album/:id", { id: "9" }, { skip: 2 });

    // c and c-prime are removed; the new album stacks on b.
    const { index, histories } = stores.history.getState();
    expect(index).toBe(2);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/b", "/album/9"]);
    expect(stores.navigate.getState().status).toBe("COMPLETED");
  });
});

describe("useNavigate: mixed flows", () => {
  let stopSweeper: () => Promise<void>;
  beforeEach(() => {
    resetStores();
    stopSweeper = startManualGateSweeper();
  });
  afterEach(async () => {
    await stopSweeper();
  });

  it("concurrent fan-out of push + replace + pop drains in arrival order", async () => {
    const { result } = renderHook(() => useNavigate(), { wrapper });

    await Promise.all([
      result.current.push("/a"),
      result.current.push("/b"),
      result.current.push("/c"),
      result.current.replace("/c-prime"),
      result.current.pop()
    ]);

    const { index, histories } = stores.history.getState();
    // push a, push b, push c → [a, b, c] idx=2
    // replace c-prime → [a, b, c-prime] idx=2
    // pop → [a, b] idx=1
    expect(index).toBe(1);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/b"]);
  });
});
