import { afterEach, beforeEach, describe, expect, it } from "vitest";

import TaskManager, { TRANSITION_GATE_BACKSTOP_MS } from "@core/TaskManager";

import createHistorySync, {
  ensureScopeHistorySync,
  readRecordedFrame,
  releaseScopeHistorySync
} from "@history/createHistorySync";
import createHistoryStore, { type History } from "@history/store";

import { createSelfPopGuard, markSelfInducedPop } from "@navigate/selfPopGuard";
import createNavigateStore from "@navigate/store";

// createHistorySync is framework-neutral: it attaches a popstate listener that
// classifies each browser Back/Forward against the core vanilla stores and parks
// a manual-gated task. Here a sweeper resolves pending tasks so the bridge
// advances, exactly like a real binding's `animationend` resolver — no React.
const root: History = {
  id: "root",
  pathname: "/",
  params: {},
  transitionName: "cupertino"
};

// Every live sync stays subscribed to window popstate; without disposal each
// test's events would also fan out into all previous tests' syncs and stores.
const activeDisposers: (() => void)[] = [];

const setup = (histories: History[] = [root], index = 0) => {
  const stores = {
    history: createHistoryStore(histories, index),
    navigate: createNavigateStore()
  };
  const dispose = createHistorySync({ stores });
  activeDisposers.push(dispose);
  return { stores, dispose };
};

let stopSweeper: (() => Promise<void>) | null = null;
const startSweeper = () => {
  let sweeping = true;
  const loop = (async () => {
    while (sweeping) {
      await new Promise((r) => setTimeout(r, 5));
      await TaskManager.resolveAllPending();
    }
  })();
  stopSweeper = async () => {
    sweeping = false;
    await loop;
  };
};

beforeEach(startSweeper);
afterEach(async () => {
  activeDisposers.splice(0).forEach((dispose) => dispose());
  await stopSweeper?.();
  stopSweeper = null;
});

// A real traversal lands the browser ON the entry before its popstate fires;
// the sync verifies the event still describes the present entry (stale queued
// events coalesce away), so the tests must move `history.state` the same way.
const firePopState = (state: Record<string, unknown>) => {
  window.history.replaceState(state, "", window.location.href);
  window.dispatchEvent(new PopStateEvent("popstate", { state }));
};

// Let the handler park its task, the sweeper resolve it, and the result run.
const settle = () => new Promise((r) => setTimeout(r, 40));

describe("createHistorySync (headless, no React)", () => {
  it("a forward (push) popstate adds the entry and settles COMPLETED", async () => {
    const { stores, dispose } = setup();
    firePopState({
      id: "a",
      index: 1,
      status: "PUSHING",
      params: {},
      transitionName: "cupertino"
    });
    await settle();

    expect(stores.history.getState().index).toBe(1);
    expect(stores.history.getState().histories.at(-1)?.id).toBe("a");
    expect(stores.navigate.getState().status).toBe("COMPLETED");
    dispose();
  });

  it("a coalesced multi-step back replays EVERY intermediate screen (chained pops)", async () => {
    // Two rapid Back presses can reach the sync as a single -2 event. The pop
    // path must not drop the middle screen: it pops one level per transition
    // and re-drives the event until the target is reached.
    const a: History = { ...root, id: "a", pathname: "/a" };
    const bEntry: History = { ...root, id: "b", pathname: "/b" };
    const { stores, dispose } = setup([root, a, bEntry], 2);
    firePopState({ id: "root", index: 0, status: "POPPING" });
    await settle();
    await settle();

    expect(stores.history.getState().index).toBe(0);
    expect(stores.history.getState().histories).toHaveLength(1);
    expect(stores.navigate.getState().status).toBe("COMPLETED");
    dispose();
  });

  it("a back (pop) popstate pops the top and settles COMPLETED", async () => {
    const a: History = { ...root, id: "a", pathname: "/a" };
    const { stores, dispose } = setup([root, a], 1);
    firePopState({ id: "root", index: 0, status: "POPPING" });
    await settle();

    expect(stores.history.getState().index).toBe(0);
    expect(stores.history.getState().histories).toHaveLength(1);
    expect(stores.history.getState().histories.at(-1)?.id).toBe("root");
    expect(stores.navigate.getState().status).toBe("COMPLETED");
    dispose();
  });

  it("a forward (replace) popstate adds the entry via addHistory", async () => {
    const { stores, dispose } = setup();
    firePopState({
      id: "b",
      index: 1,
      status: "REPLACING",
      params: {},
      transitionName: "material"
    });
    await settle();

    expect(stores.history.getState().index).toBe(1);
    expect(stores.history.getState().histories.at(-1)?.id).toBe("b");
    expect(stores.navigate.getState().status).toBe("COMPLETED");
    dispose();
  });

  it("an unrecognized popstate (no index change) is ignored", async () => {
    const { stores, dispose } = setup();
    firePopState({ id: "root", index: 0, status: "COMPLETED" });
    await settle();

    expect(stores.history.getState().index).toBe(0);
    expect(stores.history.getState().histories).toHaveLength(1);
    dispose();
  });

  it("a flemo-induced popstate is skipped via the self-pop guard", async () => {
    const { stores, dispose } = setup();
    markSelfInducedPop();
    firePopState({ id: "a", index: 1, status: "PUSHING" });
    await settle();

    expect(stores.history.getState().index).toBe(0);
    expect(stores.history.getState().histories).toHaveLength(1);
    dispose();
  });

  it("a REPLACING popstate that does not advance the index is ignored", async () => {
    const { stores, dispose } = setup();
    firePopState({ id: "x", index: 0, status: "REPLACING" });
    await settle();

    expect(stores.history.getState().index).toBe(0);
    expect(stores.history.getState().histories).toHaveLength(1);
    dispose();
  });

  it("REPRO: gap-jump then in-app push then single back must not duplicate entries", async () => {
    // The user's crash chain. Browser entries (written by a previous
    // incarnation): seed(0) p2(1) p3(2). A remounted router gap-jumps forward
    // to p3, pushes p4 in-app, then the user presses back once.
    const { stores } = setup([root], 0);

    // Forward gap-jump to p3 (browser index 2, we only have the seed).
    firePopState({
      id: "p3",
      index: 2,
      status: "PUSHING",
      params: {},
      transitionName: "cupertino"
    });
    await settle();

    // In-app push of p4 (controller writes store-index+1 = 2 → collides with p3's frame index).
    stores.history.getState().addHistory({
      id: "p4",
      pathname: "/p4",
      params: {},
      transitionName: "cupertino"
    });

    // Single browser back onto p3.
    firePopState({
      id: "p3",
      index: 2,
      status: "PUSHING",
      params: {},
      transitionName: "cupertino"
    });
    await settle();

    const { histories, index } = stores.history.getState();
    const ids = histories.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length); // ← 중복 없어야 함
    expect(histories[index]!.id).toBe("p3"); // ← 화면은 p3
  });

  it("adopts an unclassifiable entry that belongs to this router (URL and screen never diverge)", async () => {
    // A forward jump into territory written before a remount: same index as the
    // store, but a DIFFERENT entry id — no faithful animated reconstruction
    // exists, so the sync rewrites the top in place without a transition.
    const { stores } = setup([root, { ...root, id: "shown", pathname: "/shown" }], 1);

    firePopState({
      id: "orphaned",
      index: 1,
      status: "PUSHING",
      params: { n: "3" },
      transitionName: "cupertino"
    });
    await settle();

    const { histories, index } = stores.history.getState();
    expect(index).toBe(1);
    expect(histories[1]).toMatchObject({ id: "orphaned", params: { n: "3" } });
    // No transition ran: the navigation status never left IDLE.
    expect(stores.navigate.getState().status).toBe("IDLE");
  });

  it("does not adopt a same-id event (a nested router moving within our entry)", async () => {
    const { stores } = setup([root, { ...root, id: "shown", pathname: "/shown" }], 1);

    firePopState({
      id: "shown",
      index: 1,
      status: "PUSHING",
      params: {},
      transitionName: "cupertino"
    });
    await settle();

    expect(stores.history.getState().histories[1]!.pathname).toBe("/shown");
  });

  it("a task queued before disposal aborts instead of deadlocking the queue", async () => {
    // The zombie scenario: a traversal for router A queues behind an running
    // transition; router A unmounts (sync disposed) before the task runs. The
    // task must abort on arrival — if it started a transition, no screen would
    // ever fire animationend and the SHARED queue would stall forever.
    const { stores, dispose } = setup([root, { ...root, id: "second", pathname: "/a" }], 1);

    // Block the queue with an unrelated manual task so the popstate task queues.
    let releaseBlocker!: () => void;
    const blockerDone = TaskManager.addTask(
      async () => {
        await new Promise<void>((resolve) => (releaseBlocker = resolve));
      },
      { control: { manual: false } }
    );

    // A back traversal arrives while blocked, then the router dies.
    firePopState({ id: "root", index: 0, status: "IDLE", params: {} });
    await new Promise((r) => setTimeout(r, 10));
    dispose();

    releaseBlocker();
    await blockerDone;
    await settle();

    // The dead router's stores were never touched...
    expect(stores.navigate.getState().status).toBe("IDLE");
    expect(stores.history.getState().index).toBe(1);

    // ...and the queue kept flowing: a later task runs normally.
    let ran = false;
    await TaskManager.addTask(async () => {
      ran = true;
    });
    await settle();
    expect(ran).toBe(true);
  });

  it("replays every queued traversal in order (late but complete)", async () => {
    const { stores } = setup(
      [root, { ...root, id: "b", pathname: "/b" }, { ...root, id: "c", pathname: "/c" }],
      2
    );

    // Block the queue so both traversals sit queued together.
    let releaseBlocker!: () => void;
    const blockerDone = TaskManager.addTask(
      async () => {
        await new Promise<void>((resolve) => (releaseBlocker = resolve));
      },
      { control: { manual: false } }
    );

    // Two rapid backs: c → b → root. BOTH materialize in order — the product
    // shows every defined transition even when it runs late (the user's call);
    // correctness under replay is guaranteed by identity-first classification,
    // converge-then-act, and the liveness guards, and proven by the
    // convergence property suite.
    firePopState({
      id: "b",
      index: 1,
      status: "PUSHING",
      params: {},
      transitionName: "cupertino"
    });
    firePopState({
      id: "root",
      index: 0,
      status: "IDLE",
      params: {},
      transitionName: "cupertino"
    });
    await new Promise((r) => setTimeout(r, 10));

    releaseBlocker();
    await blockerDone;
    // Two sequential manual gates + the 100ms pending-poll between them.
    for (let i = 0; i < 10; i++) {
      await settle();
      if (stores.history.getState().histories.at(-1)?.id === "root") break;
    }

    const { histories, index } = stores.history.getState();
    expect(histories[index]!.id).toBe("root");
    expect(index).toBe(0);
    expect(stores.navigate.getState().status).toBe("COMPLETED");
  });

  it("ignores an event arriving after disposal (pre-task)", async () => {
    const { stores, dispose } = setup([root, { ...root, id: "second", pathname: "/a" }], 1);
    dispose();

    firePopState({ id: "root", index: 0, status: "IDLE", params: {} });
    await settle();

    expect(stores.history.getState().index).toBe(1);
    expect(stores.navigate.getState().status).toBe("IDLE");
  });

  it("ignores an entry that carries no frame of ours (foreign territory)", async () => {
    const { stores } = setup([root, { ...root, id: "second", pathname: "/a" }], 1);

    window.history.replaceState(null, "", "/elsewhere");
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    await settle();

    expect(stores.history.getState().index).toBe(1);
    expect(stores.navigate.getState().status).toBe("IDLE");
  });

  // An in-page link (`<a href="#usage">`) adds an entry the browser creates
  // itself, with no state, on the pathname of the screen it was clicked on.
  // Measured on flemo.dev: docs -> heading anchor -> Home, then Back moved the
  // URL to /docs/introduction#five-core-pieces and left Home on screen.
  it("lands Back from a pushed screen onto a fragment entry on the screen held for its pathname", async () => {
    const docs: History = { ...root, id: "docs", pathname: "/docs" };
    const { stores } = setup([root, docs, { ...root, id: "home", pathname: "/home" }], 2);

    window.history.replaceState(null, "", "/docs#usage");
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    await settle();

    expect(stores.history.getState().index).toBe(1);
    expect(stores.history.getState().histories.map((history) => history.id)).toEqual([
      "root",
      "docs"
    ]);
    expect(stores.navigate.getState().status).toBe("COMPLETED");
  });

  it("pops every level down to the nearest held screen of a fragment entry, one at a time", async () => {
    const docs: History = { ...root, id: "docs", pathname: "/docs" };
    const { stores } = setup(
      [root, docs, { ...root, id: "a", pathname: "/a" }, { ...root, id: "b", pathname: "/b" }],
      3
    );
    const popped: number[] = [];
    const unsubscribe = stores.history.subscribe((state) => popped.push(state.index));

    window.history.replaceState(null, "", "/docs#usage");
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    await settle();
    await settle();
    unsubscribe();

    expect(stores.history.getState().index).toBe(1);
    // Through /a, never straight from /b to /docs.
    expect(popped).toContain(2);
  });

  it("leaves the screen up when a fragment entry belongs to the screen already showing", async () => {
    // Back from /docs#usage to /docs, or Forward onto the anchor: the same
    // screen, so the browser's own scroll is the whole move.
    const docs: History = { ...root, id: "docs", pathname: "/docs" };
    const { stores } = setup([root, docs], 1);

    window.history.replaceState(null, "", "/docs#usage");
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    await settle();

    expect(stores.history.getState().index).toBe(1);
    expect(stores.navigate.getState().status).toBe("IDLE");
  });

  it("the disposer detaches the listener", async () => {
    const { stores, dispose } = setup();
    dispose();
    firePopState({ id: "a", index: 1, status: "PUSHING" });
    await settle();

    expect(stores.history.getState().index).toBe(0);
    expect(stores.history.getState().histories).toHaveLength(1);
  });
});

// The convergence pass: when a storm leaves the store's active entry behind the
// address bar (the traversal's event was folded, or its gate was drained by the
// backstop) and NO further popstate will arrive, the sync itself must re-drive
// the browser's present entry until content and URL agree.
describe("createHistorySync convergence pass", () => {
  const mockDriver = (pathname: string, frame: object | null) => ({
    readState: () => frame,
    readPathname: () => pathname,
    pushState: () => {},
    replaceState: () => {},
    go: () => {},
    back: () => {},
    subscribe: () => () => {}
  });

  it("converges the store onto the browser's present entry once traversals go quiet", async () => {
    const stores = {
      history: createHistoryStore([root], 0),
      navigate: createNavigateStore()
    };
    // The browser sits on /p2 (a forward whose event was lost mid-storm); the
    // store still shows the root. No popstate will ever arrive.
    const dispose = createHistorySync({
      stores,
      driver: mockDriver("/p2", {
        id: "p2",
        index: 2,
        status: "PUSHING",
        params: {},
        transitionName: "cupertino"
      }),
      consume: () => false
    });
    activeDisposers.push(dispose);

    // Wait past the quiet window; the sweeper opens the animated forward's gate.
    await new Promise((resolve) => setTimeout(resolve, 1200));

    const { histories, index } = stores.history.getState();
    expect(histories[index]!.pathname).toBe("/p2");
    expect(histories[index]!.id).toBe("p2");
  }, 10000);

  // flemo#579. A pop shows the previous screen at once and calls
  // history.back(); a loaded browser can run that step back hundreds of ms
  // late. Until its popstate comes the address is still the popped entry's,
  // which the pass must not read as a forward it lost.
  it("never converges while flemo's own step back is still unconsumed", async () => {
    const stores = {
      history: createHistoryStore([root], 0),
      navigate: createNavigateStore()
    };
    const guard = createSelfPopGuard();
    const dispose = createHistorySync({
      stores,
      driver: mockDriver("/b", {
        id: "b",
        index: 1,
        status: "PUSHING",
        params: {},
        transitionName: "cupertino"
      }),
      consume: guard.consume,
      selfInducedPending: guard.pending
    });
    activeDisposers.push(dispose);
    // The pop's history.back(), not yet run by the browser.
    guard.mark();

    await new Promise((resolve) => setTimeout(resolve, 900));

    const { histories, index } = stores.history.getState();
    expect(histories[index]!.pathname).toBe("/");
    expect(histories).toHaveLength(1);
  }, 10000);

  it("converges again once an unconsumed step back outlives the gate backstop", async () => {
    const stores = {
      history: createHistoryStore([root], 0),
      navigate: createNavigateStore()
    };
    const guard = createSelfPopGuard();
    const dispose = createHistorySync({
      stores,
      driver: mockDriver("/p2", {
        id: "p2",
        index: 2,
        status: "PUSHING",
        params: {},
        transitionName: "cupertino"
      }),
      consume: guard.consume,
      selfInducedPending: guard.pending
    });
    activeDisposers.push(dispose);
    // A step back whose popstate never comes (a no-op traversal): it must not
    // hold the convergence guarantee off for good.
    guard.mark();

    await new Promise((resolve) => setTimeout(resolve, TRANSITION_GATE_BACKSTOP_MS + 900));

    const { histories, index } = stores.history.getState();
    expect(histories[index]!.pathname).toBe("/p2");
  }, 10000);

  it("never converges over a nested Router's sub-path (same-id live frame)", async () => {
    const shellEntry: History = { ...root, id: "shell", pathname: "/docs" };
    const stores = {
      history: createHistoryStore([shellEntry], 0),
      navigate: createNavigateStore()
    };
    // The URL moved to /docs/slot but the frame under OUR key is still the
    // shell's own entry — the sub-path belongs to a nested Router. A parent
    // that converged over it would tear the nested Router down.
    const dispose = createHistorySync({
      stores,
      driver: mockDriver("/docs/slot", {
        id: "shell",
        index: 0,
        status: "PUSHING",
        params: {},
        transitionName: "cupertino"
      }),
      consume: () => false
    });
    activeDisposers.push(dispose);

    await new Promise((resolve) => setTimeout(resolve, 1200));

    const { histories, index } = stores.history.getState();
    expect(histories[index]!.pathname).toBe("/docs");
    expect(histories).toHaveLength(1);
  }, 10000);
});

// The two fold guards a queued traversal must clear before classification:
// the event must be OURS (route space) and its timeline must still exist
// (truncation epoch).
describe("createHistorySync fold guards", () => {
  it("folds an event outside this Router's route space (ownsPathname)", async () => {
    const stores = {
      history: createHistoryStore([root], 0),
      navigate: createNavigateStore()
    };
    const dispose = createHistorySync({
      stores,
      ownsPathname: (pathname) => pathname === "/" || pathname.startsWith("/mine")
    });
    activeDisposers.push(dispose);

    // A foreign zone's entry: mergeKeyedState copied a frame under our key
    // onto it, so the frame alone looks classifiable — only the pathname
    // says it is not ours to handle.
    window.history.replaceState(
      {
        id: "foreign",
        index: 1,
        status: "PUSHING",
        params: {},
        transitionName: "cupertino"
      },
      "",
      "/elsewhere"
    );
    window.dispatchEvent(
      new PopStateEvent("popstate", { state: window.history.state as Record<string, unknown> })
    );
    await settle();

    expect(stores.history.getState().index).toBe(0);
    expect(stores.history.getState().histories).toHaveLength(1);
    expect(stores.navigate.getState().status).toBe("IDLE");
    window.history.replaceState(null, "", "/");
  });

  it("folds a stale traversal after the timeline it happened on was rewritten", async () => {
    const a: History = { ...root, id: "a", pathname: "/a" };
    const { stores } = setup([root, a], 1);

    // Park the traversal behind a blocked queue, the way a real one queues
    // behind an running transition.
    let releaseBlocker!: () => void;
    const blockerDone = TaskManager.addTask(
      async () => {
        await new Promise<void>((resolve) => (releaseBlocker = resolve));
      },
      { control: { manual: false } }
    );
    firePopState({
      id: "root",
      index: 0,
      status: "POPPING",
      params: {},
      transitionName: "cupertino"
    });
    await new Promise((r) => setTimeout(r, 10));

    // Before the task runs, this Router rewrites its timeline (a push
    // truncated the forward stack — the epoch moves) AND the browser walks
    // on: the queued event now references a destroyed entry. Materializing
    // it would walk the store away from the browser, so it must fold.
    stores.history.getState().bumpTruncationEpoch();
    window.history.replaceState(
      { id: "somewhere-else", index: 2, status: "PUSHING" },
      "",
      window.location.href
    );

    releaseBlocker();
    await blockerDone;
    await settle();

    expect(stores.history.getState().index).toBe(1);
    expect(stores.history.getState().histories.at(-1)?.id).toBe("a");
    expect(stores.navigate.getState().status).toBe("IDLE");
    window.history.replaceState(null, "", "/");
  });
});

// The missed-traversal replay: a zone Router created MID-WALK (its zone's
// events fired before any sync existed under its key) replays the recorded
// tail through the normal classifier, and the recorder's read API seeds a
// remounting Router with the frame identity already on the timeline.
describe("createHistorySync zone replay and traversal recorder", () => {
  const zoneFrame = (id: string, index: number) => ({
    id,
    index,
    status: "PUSHING",
    params: {},
    transitionName: "cupertino"
  });

  it("a zone Router mounting mid-walk replays the traversals its zone missed", async () => {
    // The shell's live sync is the recorder: every traversal is recorded raw,
    // whether or not the shell itself can classify it.
    setup([root], 0);

    // The walk enters the zone (T1), then moves inside it (T2). The zone's
    // shell frame rides on BOTH entries — mergeKeyedState copies it across
    // the zone's sub-entries — which is what proves the live entry still
    // belongs to the zone at replay time.
    window.history.replaceState({ shellKey: zoneFrame("z-entry", 0) }, "", "/zone");
    window.dispatchEvent(
      new PopStateEvent("popstate", { state: window.history.state as Record<string, unknown> })
    );
    // The recorder dedupes the synchronous popstate fan-out per microtask;
    // real traversals never share one, so neither may the test's.
    await Promise.resolve();
    const rawT2 = {
      shellKey: zoneFrame("z-entry", 0),
      zoneKey: zoneFrame("z-sub", 1)
    };
    window.history.replaceState(rawT2, "", "/zone/sub");
    window.dispatchEvent(new PopStateEvent("popstate", { state: rawT2 }));
    await settle();

    // The zone Router mounts NOW, seeded on the zone's shell entry — after
    // both of its zone's events already fired.
    const zoneRoot: History = { ...root, id: "z-entry", pathname: "/zone" };
    const zoneStores = {
      history: createHistoryStore([zoneRoot], 0),
      navigate: createNavigateStore()
    };
    const dispose = createHistorySync({
      stores: zoneStores,
      driver: {
        readState: () => rawT2.zoneKey,
        readPathname: () => "/zone/sub",
        pushState: () => {},
        replaceState: () => {},
        go: () => {},
        back: () => {},
        subscribe: () => () => {}
      },
      consume: () => false,
      routerKey: "zoneKey",
      zoneEntryId: "z-entry"
    });
    activeDisposers.push(dispose);
    await settle();

    // T2's keyed frame materialized through the normal classifier: the middle
    // the zone missed shows late but complete.
    expect(zoneStores.history.getState().index).toBe(1);
    expect(zoneStores.history.getState().histories.at(-1)?.id).toBe("z-sub");

    // The recorder's read API: the most recent frame for a key on an entry —
    // and null for an unrecorded entry or a key with no frame there.
    expect(readRecordedFrame("zoneKey", "/zone/sub")).toMatchObject({ id: "z-sub" });
    expect(readRecordedFrame("zoneKey", "/zone")).toBeNull();
    expect(readRecordedFrame("zoneKey", "/never-visited")).toBeNull();
    window.history.replaceState(null, "", "/");
  });

  it("an unrecorded seed entry has no tail to replay", async () => {
    setup([root], 0);
    const zoneRoot: History = { ...root, id: "q-entry", pathname: "/quiet-zone" };
    const zoneStores = {
      history: createHistoryStore([zoneRoot], 0),
      navigate: createNavigateStore()
    };
    // The live entry carries the zone's id, so replay WOULD run — but the
    // seed pathname was never recorded (a fresh boot), so there is no tail.
    window.history.replaceState({ shellKey: zoneFrame("q-entry", 0) }, "", "/quiet-zone");
    const dispose = createHistorySync({
      stores: zoneStores,
      driver: {
        readState: () => null,
        readPathname: () => "/quiet-zone",
        pushState: () => {},
        replaceState: () => {},
        go: () => {},
        back: () => {},
        subscribe: () => () => {}
      },
      consume: () => false,
      routerKey: "zoneKey",
      zoneEntryId: "q-entry"
    });
    activeDisposers.push(dispose);
    await settle();

    expect(zoneStores.history.getState().index).toBe(0);
    expect(zoneStores.history.getState().histories).toHaveLength(1);
    window.history.replaceState(null, "", "/");
  });

  it("skips the replay when the walk has already left the zone", async () => {
    setup([root], 0);
    // A traversal is recorded on the zone's seed entry, then the browser's
    // live entry moves on to one carrying NO frame with the zone's id.
    window.history.replaceState({ shellKey: zoneFrame("left-zone", 0) }, "", "/left");
    window.dispatchEvent(
      new PopStateEvent("popstate", { state: window.history.state as Record<string, unknown> })
    );
    const rawAfter = { shellKey: zoneFrame("other-shell", 1) };
    window.history.replaceState(rawAfter, "", "/left/sub");
    window.dispatchEvent(new PopStateEvent("popstate", { state: rawAfter }));
    await settle();

    const zoneRoot: History = { ...root, id: "left-zone", pathname: "/left" };
    const zoneStores = {
      history: createHistoryStore([zoneRoot], 0),
      navigate: createNavigateStore()
    };
    const dispose = createHistorySync({
      stores: zoneStores,
      driver: {
        readState: () => null,
        readPathname: () => "/left/sub",
        pushState: () => {},
        replaceState: () => {},
        go: () => {},
        back: () => {},
        subscribe: () => () => {}
      },
      consume: () => false,
      routerKey: "zoneKey",
      zoneEntryId: "left-zone"
    });
    activeDisposers.push(dispose);
    await settle();

    // Replaying a zone the walk left would enqueue its transitions behind the
    // shell's later crossings — the tail stays folded.
    expect(zoneStores.history.getState().index).toBe(0);
    expect(zoneStores.history.getState().histories).toHaveLength(1);
    window.history.replaceState(null, "", "/");
  });
});

// The per-scope sync lifetime policy: one live sync per scope; a persistent
// scope's sync survives its binding's unmount (the zone keeps hearing
// traversals while offscreen); a non-persistent (root) scope's does not.
describe("ensureScopeHistorySync / releaseScopeHistorySync", () => {
  const scopeWith = (persistent: boolean) => {
    let subscribes = 0;
    let disposals = 0;
    const scope = {
      history: createHistoryStore([root], 0),
      navigate: createNavigateStore(),
      driver: {
        readState: () => null,
        readPathname: () => "/",
        pushState: () => {},
        replaceState: () => {},
        go: () => {},
        back: () => {},
        subscribe: () => {
          subscribes += 1;
          return () => {
            disposals += 1;
          };
        }
      },
      consume: () => false,
      persistent
    };
    return { scope, counts: () => ({ subscribes, disposals }) };
  };

  it("creates one sync per scope, however many times ensure runs", () => {
    const { scope, counts } = scopeWith(false);
    ensureScopeHistorySync(scope);
    ensureScopeHistorySync(scope);
    expect(counts().subscribes).toBe(1);
    releaseScopeHistorySync(scope);
  });

  it("keeps a persistent scope's sync across release; disposes a plain one", () => {
    const persistentScope = scopeWith(true);
    ensureScopeHistorySync(persistentScope.scope);
    releaseScopeHistorySync(persistentScope.scope);
    expect(persistentScope.counts().disposals).toBe(0);

    const plain = scopeWith(false);
    ensureScopeHistorySync(plain.scope);
    releaseScopeHistorySync(plain.scope);
    expect(plain.counts().disposals).toBe(1);
  });

  // A MEMORY SCOPE MOUNTS THE SYNC TOO, and that is what makes `driver.back()`
  // the commit on both backends — the swipe controller commits with exactly
  // that call. What it must NOT join is the pair of places the sync reads the
  // BROWSER's live entry: the module-level traversal recorder, whose entries
  // are keyed on `window.history.state` and shared by every browser Router on
  // the page, and the zone replay built on those records. A memory Router's
  // pathnames belong to a stack the document knows nothing about.
  describe("a memory scope", () => {
    const memoryDriver = (emit: {
      fire?: (event: { state: unknown; pathname: string }) => void;
    }) => ({
      readState: () => null,
      readPathname: () => "/local",
      pushState: () => {},
      replaceState: () => {},
      go: () => {},
      back: () => {},
      subscribe: (listener: (event: { state: unknown; pathname: string }) => void) => {
        emit.fire = listener;
        return () => {
          emit.fire = undefined;
        };
      }
    });

    it("pops its own stores from a driver traversal", async () => {
      const localRoot: History = { ...root, id: "m-root", pathname: "/local" };
      const stores = {
        history: createHistoryStore(
          [localRoot, { ...root, id: "m-top", pathname: "/local/top" }],
          1
        ),
        navigate: createNavigateStore()
      };
      const emit: { fire?: (event: { state: unknown; pathname: string }) => void } = {};
      const dispose = createHistorySync({
        stores,
        driver: memoryDriver(emit),
        consume: () => false,
        memory: true
      });
      activeDisposers.push(dispose);

      emit.fire?.({
        state: { id: "m-root", index: 0, status: "IDLE", params: {}, transitionName: "cupertino" },
        pathname: "/local"
      });
      await settle();

      expect(stores.history.getState().index).toBe(0);
    });

    it("keeps its traversals out of the browser-entry recorder", async () => {
      window.history.replaceState({ someKey: { id: "browser-entry", index: 0 } }, "", "/local");
      const localRoot: History = { ...root, id: "m2-root", pathname: "/local" };
      const stores = {
        history: createHistoryStore([localRoot], 0),
        navigate: createNavigateStore()
      };
      const emit: { fire?: (event: { state: unknown; pathname: string }) => void } = {};
      const dispose = createHistorySync({
        stores,
        driver: memoryDriver(emit),
        consume: () => false,
        memory: true
      });
      activeDisposers.push(dispose);

      emit.fire?.({ state: null, pathname: "/local" });
      await settle();

      // Recording it would have filed the BROWSER's live state under a pathname
      // only the memory stack knows, where a browser Router's zone replay would
      // later read it back.
      expect(readRecordedFrame("someKey", "/local")).toBeNull();
      window.history.replaceState(null, "", "/");
    });
  });
});
