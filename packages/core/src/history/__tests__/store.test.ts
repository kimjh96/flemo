import { beforeEach, describe, expect, it } from "vitest";

import createHistoryStore, { type History, type HistoryStoreApi } from "@history/store";

const makeEntry = (overrides: Partial<History> = {}): History => ({
  id: overrides.id ?? Math.random().toString(36).slice(2),
  pathname: overrides.pathname ?? "/",
  params: overrides.params ?? {},
  transitionName: overrides.transitionName ?? "cupertino"
});

let store: HistoryStoreApi;

// Fresh, isolated store per test (the factory defaults to index -1, empty stack).
const reset = () => {
  store = createHistoryStore();
};

describe("createHistoryStore: addHistory", () => {
  beforeEach(reset);

  it("multiple addHistory calls keep arrival order and walk the index", () => {
    const { addHistory } = store.getState();
    addHistory(makeEntry({ pathname: "/a" }));
    addHistory(makeEntry({ pathname: "/b" }));
    addHistory(makeEntry({ pathname: "/c" }));
    const { index, histories } = store.getState();
    expect(index).toBe(2);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/b", "/c"]);
  });
});

describe("createHistoryStore: replaceHistory", () => {
  beforeEach(reset);

  it("composes with addHistory to model 'replace current' (add new, drop old)", () => {
    const { addHistory, replaceHistory } = store.getState();
    addHistory(makeEntry({ pathname: "/a" }));
    addHistory(makeEntry({ pathname: "/b" }));
    // state: index=1, [a, b]

    // useNavigate.replace flow: addHistory(new) bumps to index=2, then
    // replaceHistory(1) drops the OLD entry at the previous index. Net is
    // "the entry at the current slot got replaced".
    const previousIndex = store.getState().index;
    addHistory(makeEntry({ pathname: "/c" }));
    replaceHistory(previousIndex);

    const { index, histories } = store.getState();
    expect(index).toBe(1);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/c"]);
  });
});

describe("createHistoryStore: popHistory", () => {
  beforeEach(reset);

  it("repeated popHistory unwinds the stack back to empty", () => {
    const { addHistory, popHistory } = store.getState();
    addHistory(makeEntry({ pathname: "/a" }));
    addHistory(makeEntry({ pathname: "/b" }));

    popHistory(1);
    popHistory(0);

    const { index, histories } = store.getState();
    expect(index).toBe(-1);
    expect(histories).toEqual([]);
  });
});

describe("createHistoryStore: popHistories", () => {
  beforeEach(reset);

  const seed = (...pathnames: string[]) => {
    const { addHistory } = store.getState();
    for (const pathname of pathnames) addHistory(makeEntry({ pathname }));
  };

  it("drops `count` entries directly below the top, keeping the top", () => {
    seed("/a", "/b", "/c", "/d"); // index=3, [a,b,c,d]

    store.getState().popHistories(1);
    // The screen directly below the top (c) is removed; d stays as the top.
    const { index, histories } = store.getState();
    expect(index).toBe(2);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/b", "/d"]);
  });

  it("drops multiple intermediates at once and keeps both the root and the top", () => {
    seed("/a", "/b", "/c", "/d"); // index=3

    store.getState().popHistories(2);
    // b and c are removed; a (root) and d (top) survive.
    const { index, histories } = store.getState();
    expect(index).toBe(1);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/d"]);
  });

  it("is a no-op for count <= 0", () => {
    seed("/a", "/b", "/c"); // index=2

    store.getState().popHistories(0);
    store.getState().popHistories(-3);

    const { index, histories } = store.getState();
    expect(index).toBe(2);
    expect(histories.map((h) => h.pathname)).toEqual(["/a", "/b", "/c"]);
  });
});

describe("createHistoryStore: setTransitionName", () => {
  beforeEach(reset);

  const seed = (...pathnames: string[]) => {
    const { addHistory } = store.getState();
    for (const pathname of pathnames) addHistory(makeEntry({ pathname, transitionName: "none" }));
  };

  it("overrides one entry's transition and leaves the rest untouched", () => {
    seed("/a", "/b", "/c"); // all "none"

    store.getState().setTransitionName(2, "cupertino");

    const { histories } = store.getState();
    expect(histories.map((h) => h.transitionName)).toEqual(["none", "none", "cupertino"]);
  });

  it("returns a fresh array and entry so subscribers re-read (immutable)", () => {
    seed("/a", "/b");
    const before = store.getState().histories;
    const beforeEntry = before[0]!;

    store.getState().setTransitionName(0, "material");

    const after = store.getState().histories;
    expect(after).not.toBe(before);
    expect(after[0]).not.toBe(beforeEntry);
    // The other entry is preserved by reference.
    expect(after[1]).toBe(before[1]);
  });

  it("is a no-op for a missing index or an unchanged value", () => {
    seed("/a");
    const before = store.getState().histories;

    store.getState().setTransitionName(5, "cupertino"); // out of range
    store.getState().setTransitionName(0, "none"); // same value

    expect(store.getState().histories).toBe(before);
  });
});

describe("createHistoryStore: pendingIndex", () => {
  beforeEach(reset);

  it("follows index on push and pop", () => {
    const { addHistory } = store.getState();
    addHistory(makeEntry({ pathname: "/a" }));
    expect(store.getState().pendingIndex).toBe(0);
    addHistory(makeEntry({ pathname: "/b" }));
    expect(store.getState().pendingIndex).toBe(1);

    store.getState().popHistory(1);
    expect(store.getState().pendingIndex).toBe(0);
  });

  it("setPendingIndex advances to a pop destination ahead of index", () => {
    const { addHistory } = store.getState();
    addHistory(makeEntry({ pathname: "/a" }));
    addHistory(makeEntry({ pathname: "/b" }));
    addHistory(makeEntry({ pathname: "/c" }));

    // A pop starts: the destination is index 1, but the leaving top stays at 2
    // until the transition resolves.
    store.getState().setPendingIndex(1);
    expect(store.getState().pendingIndex).toBe(1);
    expect(store.getState().index).toBe(2);

    // The transition resolves: both land on the destination.
    store.getState().popHistory(2);
    expect(store.getState().index).toBe(1);
    expect(store.getState().pendingIndex).toBe(1);
  });
});
