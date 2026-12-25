import { expect, test, type Page } from "@playwright/test";

import { openBench, tapAct, tapBack } from "./helpers/playground";

// A TRANSITION WITH NO CLOCK STILL CARRIES ITS SHARED ELEMENT.
//
// `none` is an instant replace, and an author who paired a `<Morph>` with it
// wanted the element to move and the screens not to. The push always did. The
// POP did not: the departing screen is taken out inside the frame it was held
// in, and the layer mirroring that hold kept the transition paused at time zero
// for its whole length before cutting the element home. Every transition with
// a clock hid it, because a screen with a clock outlives its own release.
//
// Watched as travel rather than as attributes: the defect left the transition
// staged, named and animated, and every one of those read correct.

/** The moving element's width on every frame of a transition. */
const travel = async (page: Page, act: () => Promise<void>) => {
  await page.evaluate(() => {
    const widths: number[] = [];
    const store = window as unknown as { __widths: number[]; __landed: boolean };
    store.__widths = widths;
    store.__landed = false;
    const read = () => {
      const moving = document.querySelector('[data-flemo-morph="enter"]');
      if (moving) widths.push(Math.round(moving.getBoundingClientRect().width));
      if (moving || widths.length === 0) requestAnimationFrame(read);
      else store.__landed = true;
    };
    requestAnimationFrame(read);
  });
  await act();
  await page.waitForFunction(() => (window as unknown as { __landed: boolean }).__landed);
  return page.evaluate(() => (window as unknown as { __widths: number[] }).__widths);
};

// It grew or shrank, and it did so over frames rather than in one step. A held
// transition reports one size for every frame it is stuck at.
const expectTravel = (widths: number[]) => {
  expect(Math.max(...widths)).toBeGreaterThan(Math.min(...widths) * 2);
  expect(new Set(widths).size).toBeGreaterThan(4);
};

test("a morph under the none transition moves in both directions", async ({ page }) => {
  await openBench(page, "none");

  expectTravel(await travel(page, () => tapAct(page)));
  expectTravel(await travel(page, () => tapBack(page)));
});
