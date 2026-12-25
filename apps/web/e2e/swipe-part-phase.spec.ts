import { expect, test, type Page } from "@playwright/test";

import {
  LIST_DIM,
  openBench,
  PUSHED_SCREEN,
  pushDetail,
  tapBack,
  waitForPoseAtRest
} from "./helpers/playground";

// A DRAG AND THE POP IT WALKS ARE THE SAME MOTION, OR THEY ARE A BUG.
//
// A swipe-back walks the transition's own pop at the finger. Everything riding
// those screens therefore has two ways to be driven, and until this they did
// not agree:
//
//   the transition  runs every participant on one clock, each on its own curve
//   the drag    seeked each participant through the inverse of ITS OWN curve,
//               which cancels that curve and leaves it at the gesture's own
//               fraction of its travel
//
// So a `<Part>` was at one place under a finger and another in the air at the
// same screen position, and the same hand-over read as two different motions
// depending on how it started. Reported from the playground.
//
// The DIM was the worse offender of the two and hid behind its own hooks.
// `overlay` used to drive its own drag with `onSwipe: 1 - progress / 100`,
// which opts a decorator out of the declarative rider entirely. So the wash was
// linear in the SCREEN'S POSITION under a finger while the transition ran it on
// the clock it inherits: at a screen three quarters across the transition had
// it at 0.62 and the drag at 0.245.
//
// This measures the two against each other on the one axis they share: WHERE
// THE SCREEN IS. Nothing here asserts a curve or a duration; it asserts that
// the rider is in the same place when the screen is.

interface RiderSample {
  // How far the dragged screen is across its own width, 0 to 1.
  across: number;
  opacity: number;
}

// Runs in the page, for the pop's every frame and for one still drag pose.
const installReader = (page: Page, riderSelector: string) =>
  page.evaluate(
    ({ screenSelector, riderSelector }) => {
      const read = () => {
        const screen = document.querySelector(screenSelector);
        const rider = document.querySelector(riderSelector);
        if (!screen || !rider) return null;
        const style = getComputedStyle(screen);
        const shifted =
          new DOMMatrixReadOnly(style.transform).m41 + (Number.parseFloat(style.translate) || 0);
        return {
          across: shifted / (screen.getBoundingClientRect().width || 1),
          opacity: Number.parseFloat(getComputedStyle(rider).opacity)
        };
      };
      Object.assign(window, { __readRider: read });
    },
    { screenSelector: PUSHED_SCREEN, riderSelector }
  );

const readRider = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __readRider: () => RiderSample | null }).__readRider()
  );

/** Pop the detail with Back and return the rider on every frame of it. */
const tracePop = async (page: Page): Promise<RiderSample[]> => {
  await page.evaluate(() => {
    const store = window as unknown as {
      __readRider: () => RiderSample | null;
      __pop: RiderSample[];
      __popOver: boolean;
    };
    store.__pop = [];
    store.__popOver = false;
    const tick = () => {
      const sample = store.__readRider();
      if (sample) store.__pop.push(sample);
      // The screen leaves the page when its pop is over.
      if (sample) requestAnimationFrame(tick);
      else store.__popOver = true;
    };
    tick();
  });
  await tapBack(page);
  await page.waitForFunction(() => (window as unknown as { __popOver: boolean }).__popOver);
  return page.evaluate(() => (window as unknown as { __pop: RiderSample[] }).__pop);
};

/**
 * What the pop had the rider at when the screen was this far across.
 *
 * INTERPOLATED, not nearest. The pop is sampled per frame, and a frame is a
 * long way in `across` exactly where cupertino's curve moves fastest: the
 * screen covers half its travel in the first sixth of the clock. Taking the
 * nearest sample there compares two different screen positions and charges the
 * difference to the drag. On a loaded runner that read as a 0.09 error against
 * a 0.03 one locally, which is the resolution of the trace rather than anything
 * the drag did.
 */
const popOpacityAt = (pop: RiderSample[], across: number) => {
  const sorted = [...pop].sort((a, b) => a.across - b.across);
  const after = sorted.findIndex((sample) => sample.across >= across);
  if (after <= 0) return sorted[0]!.opacity;
  const low = sorted[after - 1]!;
  const high = sorted[after]!;
  const span = high.across - low.across;
  if (span <= 0) return low.opacity;
  return low.opacity + ((high.opacity - low.opacity) * (across - low.across)) / span;
};

// Eight times the 0.006 a matched build reaches, and already less than what
// the old arithmetic missed by at the MIDDLE position: 0.067 for the chrome.
const MATCH_TOLERANCE = 0.05;

const RIDERS = [
  { name: "a part", selector: `${PUSHED_SCREEN} [data-flemo-part-name="detail-chrome"]` },
  { name: "the dim", selector: LIST_DIM }
];

for (const rider of RIDERS) {
  test(`${rider.name} is in the same place under a finger as in the pop`, async ({ page }) => {
    await openBench(page, "cupertino");
    await pushDetail(page);
    await installReader(page, rider.selector);

    const pop = await tracePop(page);
    expect(pop.length).toBeGreaterThan(10);
    // The screen went somewhere and the rider changed with it, or there is
    // nothing here to compare a drag against.
    expect(Math.max(...pop.map((sample) => sample.across))).toBeGreaterThan(0.5);
    expect(Math.max(...pop.map((sample) => sample.opacity))).toBeGreaterThan(0.8);
    expect(Math.min(...pop.map((sample) => sample.opacity))).toBeLessThan(0.2);

    const box = await pushDetail(page);
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 3, y);
    await page.mouse.down();

    const dragged: RiderSample[] = [];
    for (const fraction of [0.3, 0.55, 0.8]) {
      await page.mouse.move(box.x + box.width * fraction, y, { steps: 8 });
      await waitForPoseAtRest(page.locator(PUSHED_SCREEN));
      const sample = await readRider(page);
      expect(sample).not.toBeNull();
      dragged.push(sample!);
    }

    for (const { across, opacity } of dragged) {
      expect(Math.abs(opacity - popOpacityAt(pop, across))).toBeLessThan(MATCH_TOLERANCE);
    }
    // And the comparison is not satisfied by a rider that never moves.
    expect(dragged[0]!.opacity - dragged[2]!.opacity).toBeGreaterThan(0.15);
  });
}
