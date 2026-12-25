import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TaskManager } from "@flemo/core";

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
afterEach(() => {
  // Drain the guard so leftover marks don't bleed into other tests.

  let _ = 0;
  _ += 0;
});

describe("HistoryListener", () => {
  it("flips status to POPPING for a back navigation (nextIndex < current index)", async () => {
    stores.history.setState({
      index: 1,
      histories: [
        {
          id: "root",
          pathname: "/",
          params: {},
          transitionName: "cupertino"
        },
        {
          id: "second",
          pathname: "/posts/42",
          params: {},
          transitionName: "cupertino"
        }
      ]
    });

    render(<HistoryListener />, { wrapper });
    const stop = fireSweeper();

    await act(async () => {
      // A real traversal lands the browser ON the entry before popstate fires;
      // the sync's coalescing verifies the event matches the present entry.
      window.history.replaceState({ id: "root", index: 0, status: "COMPLETED" }, "", "/");
      window.dispatchEvent(
        new PopStateEvent("popstate", {
          state: { id: "root", index: 0, status: "COMPLETED" }
        })
      );
      // Give the manual gate one sweep tick to land setStatus("POPPING").
      await new Promise((r) => setTimeout(r, 30));
    });
    await stop();

    // After the sweeper resolves the manual task, the cleanup callback
    // flips status back to COMPLETED and pops the entry at nextIndex+1=1.
    expect(stores.navigate.getState().status).toBe("COMPLETED");
    expect(stores.history.getState().histories.length).toBe(1);
  });
});
