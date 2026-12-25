import { StrictMode, useEffect, type ReactElement, type ReactNode } from "react";

import { act } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FlemoStores } from "@flemo/core";

import Screen from "@screen/Screen";

import Route from "@Route";
import useParams from "@screen/ParamsProvider/useParams";
import useStores from "@stores/useStores";

import Router from "../Router";

// RENAMING THE SEED IS NOT MOUNTING A NEW SCREEN.
//
// A hydrating Router seeds its first frame as "root", the only id the server
// could have written, and takes the browser entry's own id one commit later.
// The renderer keyed screens on that id, so the rename read as one screen
// leaving and another arriving: React threw away the server's DOM and mounted
// the page a second time on every reload of a pushed entry (flemo#576).

const RESTORED = "1788648834008-1788648872620-ccjmp40m9";
const INNER_RESTORED = "1788648834008-1788648890001-k2h7p0x1q";

let mounts: string[] = [];
let scopes: Record<string, FlemoStores> = {};
let errors: string[] = [];
let root: Root | null = null;
let consoleError: ReturnType<typeof vi.spyOn>;

function Page({ name, children }: { name: string; children?: ReactNode }) {
  const stores = useStores();
  const params = useParams() as Record<string, string>;
  scopes[name] = stores;
  useEffect(() => {
    mounts.push(name);
  }, [name]);
  return (
    <Screen>
      <p data-page={name}>{JSON.stringify(params)}</p>
      {children}
    </Screen>
  );
}

function Beside({ children }: { children: ReactNode }) {
  return (
    <>
      <Page name="outer" />
      {children}
    </>
  );
}

const app = (
  <Router initPath="/detail">
    <Route path="/" element={<Page name="list" />} />
    <Route path="/detail" element={<Page name="detail" />} />
  </Router>
);

const inner = (
  <Router initPath="/tabs/one">
    <Route path="/tabs/one" element={<Page name="one" />} />
  </Router>
);

const nestedIn = (element: ReactElement) => (
  <Router initPath="/tabs/one">
    <Route path="/tabs/:tab" element={element} />
  </Router>
);

const screenOf = (container: HTMLElement, name: string) =>
  container.querySelector(`[data-page="${name}"]`)!.closest("[data-flemo-screen]")!;

/** Hydrate once to learn the key the Router's own frames live under. */
const serverPage = async (tree: ReactNode, name: string, pathname: string) => {
  // jsdom has a window, so the "server" render reads this address too.
  window.history.replaceState(null, "", pathname);
  const html = renderToString(tree);
  const probe = document.createElement("div");
  probe.innerHTML = html;
  const probeRoot = await act(async () => hydrateRoot(probe, tree));
  const routerKey = scopes[name].routerKey!;
  act(() => probeRoot.unmount());
  mounts = [];
  scopes = {};

  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.appendChild(container);
  return { container, routerKey };
};

const frame = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  index: 2,
  status: "PUSHING",
  params: {},
  transitionName: "cupertino",
  ...over
});

const hydrate = async (container: HTMLElement, tree: ReactNode) => {
  root = await act(async () => hydrateRoot(container, tree));
};

const hydrationErrors = () =>
  errors.filter((entry) => /hydrat|didn't match|server rendered HTML/i.test(entry));

beforeEach(() => {
  mounts = [];
  scopes = {};
  errors = [];
  consoleError = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    errors.push(args.map((value) => String(value)).join(" "));
  });
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  consoleError.mockRestore();
  window.history.replaceState(null, "", "/");
  document.body.innerHTML = "";
});

describe("adopting the browser entry's id after hydration", () => {
  it("renames the server's screen in place and mounts it once", async () => {
    const { container, routerKey } = await serverPage(app, "detail", "/detail");
    window.history.replaceState({ [routerKey]: frame(RESTORED) }, "", "/detail");
    const served = screenOf(container, "detail");

    await hydrate(container, app);

    expect(served.isConnected).toBe(true);
    expect(screenOf(container, "detail")).toBe(served);
    expect(served.getAttribute("data-flemo-screen")).toBe(RESTORED);
    expect(mounts).toEqual(["detail"]);
    expect(hydrationErrors()).toEqual([]);
  });

  it("keeps the server's screen under StrictMode's repeated effects", async () => {
    const tree = <StrictMode>{app}</StrictMode>;
    const { container, routerKey } = await serverPage(tree, "detail", "/detail");
    window.history.replaceState({ [routerKey]: frame(RESTORED) }, "", "/detail");
    const served = screenOf(container, "detail");

    await hydrate(container, tree);

    expect(screenOf(container, "detail")).toBe(served);
    expect(served.getAttribute("data-flemo-screen")).toBe(RESTORED);
    expect(hydrationErrors()).toEqual([]);
  });

  it("moves the screen's registrations to the adopted id", async () => {
    const { container, routerKey } = await serverPage(app, "detail", "/detail");
    window.history.replaceState({ [routerKey]: frame(RESTORED) }, "", "/detail");

    await hydrate(container, app);

    expect(Object.keys(scopes.detail.screen.getState().screenSurfaces)).toEqual([RESTORED]);
  });

  // A param the URL does not carry (a push with extra params, a step) lives only
  // in the browser entry. The remount used to be what delivered it.
  it("hands the entry's own params to the screen it kept", async () => {
    const { container, routerKey } = await serverPage(app, "detail", "/detail");
    window.history.replaceState(
      { [routerKey]: frame(RESTORED, { params: { from: "list" } }) },
      "",
      "/detail"
    );
    const served = screenOf(container, "detail");

    await hydrate(container, app);

    expect(screenOf(container, "detail")).toBe(served);
    expect(served.textContent).toBe('{"from":"list"}');
    expect(hydrationErrors()).toEqual([]);
  });

  // The first entry of a stack is literally called "root", so a render key
  // spelled the same would let Back reuse the reloaded screen for another page.
  it("mounts a different screen when Back adopts the stack's first entry", async () => {
    const { container, routerKey } = await serverPage(app, "detail", "/detail");
    window.history.replaceState({ [routerKey]: frame(RESTORED) }, "", "/detail");
    await hydrate(container, app);
    const served = screenOf(container, "detail");

    act(() => {
      scopes.detail.history.getState().adoptHistory({
        id: "root",
        pathname: "/",
        params: { page: "first" },
        transitionName: "cupertino"
      });
    });

    expect(served.isConnected).toBe(false);
    expect(mounts).toEqual(["detail", "list"]);
    expect(screenOf(container, "list").textContent).toBe('{"page":"first"}');
  });

  // A nested Router's frames live under a key built from its screen's entry id.
  // Building it from the seed's "root" would strand every frame written before
  // the reload, whichever part of the route it renders in.
  it.each([
    ["inside the screen", () => <Page name="outer">{inner}</Page>],
    ["beside the screen", () => <Beside>{inner}</Beside>]
  ])("finds a nested Router's frames from before the reload, %s", async (_, zone) => {
    const tree = nestedIn(zone());
    const { container, routerKey } = await serverPage(tree, "outer", "/tabs/one");
    const innerKey = `_F_${routerKey}${RESTORED}_`;
    window.history.replaceState(
      { [routerKey]: frame(RESTORED), [innerKey]: frame(INNER_RESTORED, { index: 1 }) },
      "",
      "/tabs/one"
    );
    const servedInner = screenOf(container, "one");

    await hydrate(container, tree);

    expect(scopes.one.routerKey).toBe(innerKey);
    expect(scopes.one.zoneEntryId).toBe(RESTORED);
    expect(screenOf(container, "one")).toBe(servedInner);
    expect(servedInner.getAttribute("data-flemo-screen")).toBe(INNER_RESTORED);
    expect([...mounts].sort()).toEqual(["one", "outer"]);
    expect(Object.keys(window.history.state).sort()).toEqual([routerKey, innerKey].sort());
    expect(hydrationErrors()).toEqual([]);
  });
});
