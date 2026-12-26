import { beforeEach, describe, expect, it, vi } from "vitest";

import createRouterDriver, { usesMemoryHistory } from "@history/createRouterDriver";
import createBrowserHistoryDriver from "@history/historyDriver";
import stampRouterEntry from "@history/stampRouterEntry";
import createHistoryStore from "@history/store";

const KEY = "_F_test_";

describe("a Router's browser driver", () => {
  beforeEach(() => window.history.replaceState(null, "", "/members/7"));

  it("is the browser's unless the Router asks for memory", () => {
    const driverFor = (mode: "browser" | "memory" | undefined) =>
      createRouterDriver({ memory: usesMemoryHistory(mode), routerKey: KEY });

    expect(driverFor(undefined)?.readPathname()).toBe("/members/7");
    expect(driverFor("browser")?.readPathname()).toBe("/members/7");
    expect(driverFor("memory")).toBeNull();
  });

  it("is the app's own when it brings one, which a memory Router never builds", () => {
    const own = createBrowserHistoryDriver(KEY);
    const createDriver = vi.fn(() => own);

    expect(createRouterDriver({ memory: true, routerKey: KEY, createDriver })).toBeNull();
    expect(createDriver).not.toHaveBeenCalled();
    expect(createRouterDriver({ memory: false, routerKey: KEY, createDriver })).toBe(own);
    expect(createDriver).toHaveBeenCalledWith(KEY);
  });

  it("stamps the entry with the first screen's params, and nothing for a memory Router", () => {
    const history = createHistoryStore(
      [{ id: "root", pathname: "/members/7", params: { id: "7" }, transitionName: "cupertino" }],
      0
    );
    const stamp = (driver: Parameters<typeof stampRouterEntry>[0]["driver"]) =>
      stampRouterEntry({
        driver,
        history,
        routerKey: KEY,
        nested: false,
        seedPathname: "/members/7",
        defaultTransitionName: "cupertino"
      });

    stamp(null);
    expect(window.history.state).toBeNull();

    stamp(createBrowserHistoryDriver(KEY));
    expect(window.history.state[KEY]).toMatchObject({ id: "root", params: { id: "7" } });
  });
});
