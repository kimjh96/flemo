import { expect, test } from "@playwright/test";

import { openBench, PUSHED_SCREEN, pushDetail } from "./helpers/playground";

// A RELEASE IS THE ONLY ANIMATION ITS ELEMENT CARRIES.
//
// A swipe stages three animations per element: the drag (paused, `fill:
// both`) and the two legs a release can play. Releasing used to play one leg
// with the other two left attached on the same properties, and neither engine
// drew that leg as it should: Blink would not composite it and stepped the
// returning screen by whole pixels, and Safari kept drawing the paused drag
// pose, so the dim and the shared header's Parts froze for the whole release
// and cut at the end. Both were only ever visible on the glass; script reads
// the leg's values fine. What a real browser CAN be asked is the condition
// both failures came from, so that is what this pins.

// Into the release: past the frames in which the drag hands over to it.
const INTO_RELEASE_MS = 50;

for (const [label, reach] of [
  ["commit", 0.6],
  ["cancel", 0.15]
] as const) {
  test(`a ${label} release leaves one animation on each element it moves`, async ({ page }) => {
    await openBench(page, "cupertino");
    const box = await pushDetail(page);
    const y = box.y + box.height * 0.6;
    await page.mouse.move(box.x + 4, y);
    await page.mouse.down();
    for (let step = 1; step <= 12; step += 1) {
      await page.mouse.move(box.x + 4 + box.width * reach * (step / 12), y);
    }
    await page.mouse.up();

    // Mid-release: every element the gesture moved is moving its leg. Read on
    // the frame that finds the leg running, so a slow runner cannot miss it.
    const handle = await page.waitForFunction(
      ({ selector, into }) => {
        const leg = document
          .querySelector(selector)
          ?.getAnimations()
          .find((animation) => animation.playState === "running");
        if (Number(leg?.currentTime ?? 0) < into) return null;
        const stage = document.querySelector("[data-playground-stage]")!;
        const moved = [
          ...stage.querySelectorAll<HTMLElement>("[data-flemo-screen], [data-flemo-decorator]")
        ];
        return moved.map((element) => element.getAnimations().length).filter((count) => count > 0);
      },
      { selector: PUSHED_SCREEN, into: INTO_RELEASE_MS },
      { polling: "raf" }
    );
    const counts = (await handle.jsonValue())!;

    expect(counts.length).toBeGreaterThan(0);
    expect(counts.every((count) => count === 1)).toBe(true);
  });
}
