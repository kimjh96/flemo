import { expect, test } from "@playwright/test";

import { navButton } from "./helpers/flemo";

// A ROUTER'S TRANSITION DOES NOT RESTART ANOTHER ROUTER'S.
//
// The docs page carries a live demo, a Router of its own that plays itself.
// When the header's Home tap started the shell's transition while the demo was
// partway through a push, the shell flipped the page-wide head gate the demo's
// compiled animation was matched under. Its animation-name changed, the
// browser restarted it from the first frame, and the demo's arriving screen
// jumped back and slid in again over the screen under it, which read as the
// page flashing back.

// The stretch of the demo's push the tap lands in: well into the motion, with
// enough of it left to watch what the shell's transition does to its clock.
const TAP_FROM_MS = 120;
const TAP_BEFORE_MS = 300;

interface DemoFrame {
  animationName: string;
  time: number;
  shellMoving: boolean;
}

test("a demo's running push keeps its clock when the shell navigates away", async ({ page }) => {
  await page.goto("/docs/introduction");

  // The tap is made in the page, on the frame that finds the demo partway: a
  // tap sent from outside can arrive after a slow runner's demo has landed.
  const frames = await navButton(page, "Home").evaluate(
    (home, { from, before }) =>
      new Promise<DemoFrame[]>((resolve) => {
        const pushingDemo = () =>
          document.querySelector(
            'figure [data-flemo-screen][data-flemo-active="true"][data-flemo-status="PUSHING"]'
          );
        const runningAnimation = (screen: Element) =>
          screen.getAnimations().find((animation) => animation.playState === "running") as
            CSSAnimation | undefined;
        const shellMoving = () =>
          [...document.querySelectorAll('[data-flemo-screen][data-flemo-status="PUSHING"]')].some(
            (screen) => !screen.parentElement?.closest("[data-flemo-screen]")
          );

        const watch = (screen: Element, frames: DemoFrame[]) => {
          if (screen.getAttribute("data-flemo-status") !== "PUSHING") {
            resolve(frames);
            return;
          }
          const animation = runningAnimation(screen);
          if (animation) {
            frames.push({
              animationName: animation.animationName,
              time: Number(animation.currentTime),
              shellMoving: shellMoving()
            });
          }
          requestAnimationFrame(() => watch(screen, frames));
        };

        const waitForDemo = () => {
          const screen = pushingDemo();
          const time = Number((screen && runningAnimation(screen)?.currentTime) ?? 0);
          if (screen && time > from && time < before) {
            (home as HTMLElement).click();
            watch(screen, []);
          } else {
            requestAnimationFrame(waitForDemo);
          }
        };
        waitForDemo();
      }),
    { from: TAP_FROM_MS, before: TAP_BEFORE_MS }
  );

  // Both moved at once, or there was no overlap to check.
  expect(frames.some((frame) => frame.shellMoving)).toBe(true);
  // One animation throughout, and its clock only moves forward.
  expect(new Set(frames.map((frame) => frame.animationName)).size).toBe(1);
  const times = frames.map((frame) => frame.time);
  expect(times).toEqual([...times].sort((a, b) => a - b));
});
