import { act, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { TaskManager } from "@flemo/core";
import type { HistoryStore } from "@flemo/core";

import HistoryListener from "@history/HistoryListener";

import { createTestStores, storesWrapper } from "@stores/__tests__/testUtils";

import type { FlemoStores } from "@stores/StoreContext";

let stores: FlemoStores;
let wrapper: ReturnType<typeof storesWrapper>;

const resetStores = () => {
  stores = createTestStores();
  wrapper = storesWrapper(stores);
  stores.history.setState({
    index: 0,
    histories: [
      {
        id: "root",
        pathname: "/",
        params: {},
        transitionName: "cupertino"
      }
    ]
  });
  stores.navigate.setState({ status: "COMPLETED", transitionTaskId: null });
};

const twoEntries = (): Pick<HistoryStore, "index" | "histories"> => ({
  index: 1,
  histories: [
    { id: "root", pathname: "/", params: {}, transitionName: "cupertino" },
    { id: "second", pathname: "/posts/42", params: {}, transitionName: "cupertino" }
  ]
});

// A real traversal lands the browser ON the entry before popstate fires; the
// sync's coalescing verifies the event matches the present entry.
const goBackToRoot = () => {
  const state = { id: "root", index: 0, status: "COMPLETED" };
  window.history.replaceState(state, "", "/");
  window.dispatchEvent(new PopStateEvent("popstate", { state }));
};

const fireSweeper = () => {
  let sweeping = true;
  const loop = (async () => {
    while (sweeping) {
      await new Promise((r) => setTimeout(r, 8));
      await TaskManager.resolveAllPending();
    }
  })();
  return async () => {
    sweeping = false;
    await loop;
  };
};

beforeEach(resetStores);

describe("HistoryListener", () => {
  it("flips status to POPPING for a back navigation (nextIndex < current index)", async () => {
    stores.history.setState(twoEntries());

    render(<HistoryListener />, { wrapper });
    const stop = fireSweeper();

    act(goBackToRoot);
    await waitFor(() => expect(stores.history.getState().histories).toHaveLength(1));
    await stop();

    // After the sweeper resolves the manual task, the cleanup callback
    // flips status back to COMPLETED and pops the entry at nextIndex+1=1.
    expect(stores.navigate.getState().status).toBe("COMPLETED");
  });

  it("leaves a scope's stack alone once its listener has unmounted", async () => {
    const unmountedStores = stores;
    unmountedStores.history.setState(twoEntries());
    render(<HistoryListener />, { wrapper }).unmount();

    // A live scope handles the same Back, so its pop is the moment a listener
    // left behind would have popped too. The status cannot tell: it is COMPLETED
    // again by then either way.
    resetStores();
    stores.history.setState(twoEntries());
    render(<HistoryListener />, { wrapper });
    const stop = fireSweeper();
    act(goBackToRoot);
    await waitFor(() => expect(stores.history.getState().histories).toHaveLength(1));
    await stop();

    expect(unmountedStores.history.getState().histories).toHaveLength(2);
  });
});
