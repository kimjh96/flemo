import { expect, test, type Page } from "@playwright/test";

import { openBench, PUSHED_SCREEN, pushDetail, waitForPoseAtRest } from "./helpers/playground";

// WHAT A DECLARED DRAG DOES ON GLASS, which is the one thing its unit tests
// cannot answer.
//
// Those run in jsdom against a stubbed `element.animate`, so what they check is
// that the right keyframes were assembled. Whether a browser then interpolates
// through a stop the way the declaration meant, and whether the scrub lands on
// that stop at the progress it claims, is a question only a real engine
// answers. The `tether` bench case exists to be asked it: its drag spends the
// screen's opacity by a third of the way across and keeps sliding for the rest,
// and it carries the floating header by hand while flemo keeps the screens.

/** The dragged screen's travel and opacity, and its header's own offset. */
const readDrag = (page: Page) =>
  page.locator(PUSHED_SCREEN).evaluate((element) => {
    const screen = element as HTMLElement;
    const header = screen.querySelector<HTMLElement>("header");
    const style = getComputedStyle(screen);
    return {
      x: new DOMMatrixReadOnly(style.transform).m41,
      opacity: Number(style.opacity),
      // What the SCREEN carries inline. A scrubbed screen is moved by an
      // animation, so this stays empty however far the drag has gone.
      screenInline: screen.style.transform,
      headerX: header ? new DOMMatrixReadOnly(getComputedStyle(header).transform).m41 : null,
      headerInline: header ? header.style.transform : null
    };
  });

test.describe("a drag declared with stops", () => {
  test("spends one property early while another keeps travelling", async ({ page }) => {
    await openBench(page, "tether");
    const box = await pushDetail(page);

    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 5, y);
    await page.mouse.down();

    const at = async (fraction: number) => {
      await page.mouse.move(box.x + box.width * fraction, y, { steps: 8 });
      await waitForPoseAtRest(page.locator(PUSHED_SCREEN));
      return readDrag(page);
    };

    // WHERE the stop lands under the finger is not the invariant, and pinning
    // it would be pinning the easing and the span arithmetic with it. What a
    // stop MEANS is that one property arrives and holds while another carries
    // on, and that is what is read here.
    const early = await at(0.15);
    const settled = await at(0.6);
    const later = await at(0.8);
    const latest = await at(0.95);

    // The fade is spent: far down from where it started, then unmoved across
    // the rest of the drag.
    expect(early.opacity).toBeGreaterThan(0.7);
    expect(settled.opacity).toBeLessThan(0.45);
    expect(Math.abs(latest.opacity - later.opacity)).toBeLessThan(0.02);

    // And the slide has not stopped with it.
    expect(later.x).toBeGreaterThan(settled.x + box.width * 0.1);
    expect(latest.x).toBeGreaterThan(later.x + box.width * 0.1);
  });

  test("keeps the screen on an animation while a hook carries the header", async ({ page }) => {
    await openBench(page, "tether");
    const box = await pushDetail(page);

    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 5, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.4, y, { steps: 12 });
    await waitForPoseAtRest(page.locator(PUSHED_SCREEN));

    const mid = await readDrag(page);
    // The screen moved, and NOT by anyone writing to it: declaring where the
    // drag goes keeps it on the scrub even though this transition also writes
    // a hook, so its inline transform is untouched.
    expect(mid.x).toBeGreaterThan(box.width * 0.2);
    expect(mid.screenInline).toBe("");
    // The header is the hook's, so it IS written per frame, and it trails the
    // screen rather than riding it.
    expect(mid.headerInline).not.toBe("");
    expect(mid.headerX).toBeLessThan(0);
  });
});
