import { expect, test } from "@playwright/test";

import { navButton, trackConsoleErrors, waitForNavIdle } from "./helpers/flemo";

// flemo runs one navigation at a time: a push is ignored while the previous
// transition is still animating. Real users pause between taps; the tests wait
// for the engine to report the transition over (a fixed pause cannot bound a
// stalled CI runner's honest wall-clock completion) before the next click.

test.describe("shell navigation", { tag: "@desktop" }, () => {
  // Regression: going back and forth between menus used to wedge the shared task
  // queue and freeze all navigation. Every hop must still take effect.
  test("repeated back-and-forth navigation never freezes", async ({ page }) => {
    const { errors } = trackConsoleErrors(page);
    await page.goto("/");
    await expect(navButton(page, "Home")).toHaveAttribute("aria-current", "page");

    const hops = ["Showcase", "Docs", "Home", "Showcase", "Home", "Docs"];
    for (const label of hops) {
      await navButton(page, label).click();
      await expect(navButton(page, label)).toHaveAttribute("aria-current", "page");
      await waitForNavIdle(page);
    }

    expect(errors).toEqual([]);
  });

  // Regression: re-clicking the current menu is a no-op. A second push of the
  // same page looks the same, so what tells them apart is where Back lands.
  test("re-clicking the active menu adds nothing to go Back through", async ({ page }) => {
    await page.goto("/");
    await waitForNavIdle(page);
    await navButton(page, "Showcase").click();
    await expect(navButton(page, "Showcase")).toHaveAttribute("aria-current", "page");
    await waitForNavIdle(page);

    await navButton(page, "Showcase").click();
    await waitForNavIdle(page);

    await page.goBack();
    await expect(navButton(page, "Home")).toHaveAttribute("aria-current", "page");
  });
});
