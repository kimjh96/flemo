import { expect, type Locator, type Page } from "@playwright/test";

import { waitForNavIdle } from "./flemo";

// The act every bench's list opens on. Its card is what the specs push from.
const ACT = "Aria Wave";

// The screen on top of the bench's own stack. `root` is the list under it.
export const PUSHED_SCREEN =
  '[data-playground-stage] [data-flemo-screen][data-flemo-active="true"]:not([data-flemo-screen="root"])';

// The dim over the list, which a pop clears.
export const LIST_DIM =
  '[data-playground-stage] [data-flemo-decorator][data-flemo-decorator-owner="root"]';

export interface ScreenBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function benchStage(page: Page): Locator {
  return page.locator("[data-playground-stage]");
}

// Every step below acts on a locator, so a control, a card, or a screen that is
// no longer there fails the spec instead of leaving it nothing to check.
export async function openBench(page: Page, bench: string): Promise<void> {
  await page.goto("/en/playground");
  const control = page.getByRole("radio", { name: bench, exact: true });
  await control.click();
  await expect(control).toHaveAttribute("aria-checked", "true");
  await benchStage(page).scrollIntoViewIfNeeded();
  await waitForNavIdle(page);
}

export async function openPosters(page: Page): Promise<void> {
  await benchStage(page).getByRole("button", { name: "Posters" }).click();
  // Both tab screens mark the tab during the move, so one mark left means the
  // list has gone and the grid is what a tap lands on.
  await expect(benchStage(page).locator('[aria-current="page"]')).toHaveCount(1);
  await expect(benchStage(page).locator('[aria-current="page"]')).toHaveText("Posters");
  await waitForNavIdle(page);
}

export async function tapAct(page: Page): Promise<void> {
  await benchStage(page).locator("button", { hasText: ACT }).first().click();
}

/** Push the act's detail and return where its screen sits, for a pointer to land in. */
export async function pushDetail(page: Page): Promise<ScreenBox> {
  await tapAct(page);
  const screen = page.locator(PUSHED_SCREEN);
  await expect(screen).toBeVisible();
  await waitForNavIdle(page);
  return screen.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { id: element.getAttribute("data-flemo-screen") ?? "", x, y, width, height };
  });
}

export async function tapBack(page: Page): Promise<void> {
  await benchStage(page).getByRole("button", { name: "Back", exact: true }).first().click();
}

/** Wait until the popped detail has left the page, which ends its landing. */
export async function waitForDetailGone(page: Page, detail: ScreenBox): Promise<void> {
  await expect(page.locator(`[data-flemo-screen="${detail.id}"]`)).toHaveCount(0);
}

/**
 * Wait until a screen draws the same pose on consecutive frames.
 *
 * A drag moves the screen on the frame after the pointer event, so a read taken
 * right after a move can see the previous pose.
 */
export async function waitForPoseAtRest(screen: Locator): Promise<void> {
  await screen.evaluate(async (screen) => {
    // Two repeats: the first can be the frame before the move was drawn.
    const REPEATS = 2;
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const pose = () => {
      const style = getComputedStyle(screen);
      return `${style.transform} ${style.translate} ${style.opacity}`;
    };
    let last = pose();
    for (let repeats = 0; repeats < REPEATS;) {
      await nextFrame();
      const now = pose();
      repeats = now === last ? repeats + 1 : 0;
      last = now;
    }
  });
}
