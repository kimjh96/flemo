import { afterEach, beforeEach, describe, expect, it } from "vitest";

import createBrowserHistoryDriver from "../historyDriver";
import resolveInitialLocation from "../resolveInitialLocation";

const INIT_PATH = "/playground/1?code=x";

const locationOf = (overrides: Partial<Parameters<typeof resolveInitialLocation>[0]> = {}) =>
  resolveInitialLocation({
    initPath: INIT_PATH,
    nested: false,
    memory: false,
    browserDriver: createBrowserHistoryDriver(),
    ...overrides
  });

describe("resolveInitialLocation", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/docs?lang=ko");
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("reads the live location for a root browser Router", () => {
    expect(locationOf()).toEqual({ pathname: "/docs", search: "?lang=ko" });
  });

  it("reads the pathname through the driver, so a driver that rewrites URLs is followed", () => {
    const browserDriver = { ...createBrowserHistoryDriver(), readPathname: () => "/rewritten" };

    expect(locationOf({ browserDriver })).toEqual({ pathname: "/rewritten", search: "?lang=ko" });
  });

  it.each([
    ["a nested Router", { nested: true }],
    ["a memory Router", { memory: true, browserDriver: null }]
  ])("splits initPath for %s", (_, overrides) => {
    expect(locationOf(overrides)).toEqual({ pathname: "/playground/1", search: "?code=x" });
  });

  it.each(["", "?code=x"])("falls back to the root path for initPath %j", (initPath) => {
    expect(locationOf({ nested: true, initPath })).toEqual({ pathname: "/", search: initPath });
  });
});
