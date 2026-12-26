import { describe, expect, it, vi } from "vitest";

import type { HistoryDriver } from "@history/historyDriver";
import createMemoryHistoryDriver from "@history/memoryHistoryDriver";

import { subscribeOutsideScreenStep } from "@navigate/outsideScreenStep";

const openMenu = { step: true, params: { open: "menu" } };

const driverOnStep = () => {
  const driver = createMemoryHistoryDriver();
  driver.pushState(openMenu, "/home?open=menu");
  return driver;
};

// The driver tells its listeners after the call returns. This one joins last, so
// everyone else has heard the traversal by the time it resolves.
const traverse = (driver: HistoryDriver, delta: number) =>
  new Promise<void>((resolve) => {
    const dispose = driver.subscribe(() => {
      dispose();
      resolve();
    });
    driver.go(delta);
  });

describe("subscribeOutsideScreenStep", () => {
  it("reports the step already open, then the one each traversal lands on", async () => {
    const driver = driverOnStep();
    const onStep = vi.fn();

    const dispose = subscribeOutsideScreenStep({ routePath: "", driver, onStep });
    expect(onStep.mock.calls).toEqual([[{ open: "menu" }]]);

    await traverse(driver, -1);
    expect(onStep).toHaveBeenLastCalledWith(null);

    dispose();
    onStep.mockClear();
    await traverse(driver, 1);
    expect(onStep).not.toHaveBeenCalled();
  });

  it("reports nothing to a screen, which reads its step from its params", async () => {
    const driver = driverOnStep();
    const onStep = vi.fn();

    subscribeOutsideScreenStep({ routePath: "/home", driver, onStep });
    await traverse(driver, -1);

    expect(onStep).not.toHaveBeenCalled();
  });
});
