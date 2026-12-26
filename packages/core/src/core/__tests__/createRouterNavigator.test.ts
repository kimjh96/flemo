import { afterEach, describe, expect, it, vi } from "vitest";

import createRouterNavigator from "../createRouterNavigator";
import createRouterScope from "../createRouterScope";
import TaskManager from "../TaskManager";

import type { RouterScopeNode } from "../routerScopeChain";

// No binding renders here, so nothing would ever finish a transition.
const node = (name: string, parent: RouterScopeNode | null): RouterScopeNode => ({
  name,
  stores: createRouterScope({
    routePaths: ["/", "/members/:id"],
    pathname: "/",
    search: "",
    defaultTransitionName: "none",
    memory: true,
    browserDriver: null,
    hostedScope: null
  }),
  routePaths: ["/", "/members/:id"],
  strictRoutes: false,
  parent,
  depth: parent ? parent.depth + 1 : 0
});

const status = ({ stores }: RouterScopeNode) => stores.navigate.getState().status;

// Stands in for the binding, which finishes a transition when its animation ends.
const finishPush = async (target: RouterScopeNode) => {
  const { stores } = target;
  const pushed = createRouterNavigator({ scope: target, stores }).push("/members/:id", { id: "1" });
  await vi.waitFor(() => expect(status(target)).toBe("PUSHING"));
  await TaskManager.resolveAllPending();
  await pushed;
};

const stack = ({ stores }: RouterScopeNode) =>
  stores.history.getState().histories.map(({ pathname }) => pathname);

describe("createRouterNavigator", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  const nested = () => {
    const outer = node("outer", null);
    const inner = node("inner", outer);
    return { outer, inner, base: { scope: inner, stores: inner.stores } };
  };

  it("runs a call against the nearest Router when nothing names one", async () => {
    const { outer, inner, base } = nested();
    void createRouterNavigator(base).push("/members/:id", { id: "1" });

    await vi.waitFor(() => expect(stack(inner)).toEqual(["/", "/members/1"]));
    expect(stack(outer)).toEqual(["/"]);
  });

  it("runs a call against its default target, unless the call names another", async () => {
    const { outer, inner, base } = nested();
    const toParent = createRouterNavigator({ ...base, defaultTarget: "parent" });
    void toParent.push("/members/:id", { id: "2" });
    void toParent.push("/members/:id", { id: "3" }, { router: "current" });

    await vi.waitFor(() => {
      expect(stack(outer)).toEqual(["/", "/members/2"]);
      expect(stack(inner)).toEqual(["/", "/members/3"]);
    });
  });

  it("pops the Router the call names, and leaves the nearest one alone", async () => {
    const { outer, inner, base } = nested();
    await finishPush(outer);
    await finishPush(inner);

    void createRouterNavigator(base).pop({ router: "outer" });

    await vi.waitFor(() => expect(status(outer)).toBe("POPPING"));
    expect(status(inner)).toBe("COMPLETED");
  });

  it("navigates nowhere in production when no Router has the name", async () => {
    // A mistyped name must not take a shipped app down with it.
    vi.stubEnv("NODE_ENV", "production");
    const { outer, inner, base } = nested();
    const navigator = createRouterNavigator({ ...base, defaultTarget: "missing" });

    await navigator.push("/members/:id", { id: "1" });
    await navigator.replace("/members/:id", { id: "1" });
    await navigator.pop();

    expect([stack(outer), stack(inner)]).toEqual([["/"], ["/"]]);
    expect([status(outer), status(inner)]).toEqual(["IDLE", "IDLE"]);
  });

  it("works on a bare store bundle, where a named Router is an error", async () => {
    const { stores } = node("unused", null);
    const navigator = createRouterNavigator({ scope: null, stores });

    expect(() => navigator.pop({ router: "app" })).toThrow(/no <Router name="app">/);

    void navigator.push("/members/:id", { id: "1" });
    await vi.waitFor(() =>
      expect(stores.history.getState().histories.at(-1)?.pathname).toBe("/members/1")
    );
  });

  it("reports, without throwing, a path the target Router does not declare", () => {
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    const { inner } = nested();

    void createRouterNavigator({ scope: inner, stores: inner.stores }).push("/unknown");

    expect(report).toHaveBeenCalledWith(expect.stringContaining("/unknown"));
  });
});
