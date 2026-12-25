import { expect, test } from "@playwright/test";

// A DEMO ON A COVERED PAGE STOPS PLAYING.
//
// A doc page another page covers still intersects the viewport, so the
// IntersectionObserver gate kept its live demos autoplaying underneath. A page
// turn then froze a demo Router mid-transition until the reader came back, and
// the devtools recorder read that as a multi-second stall. The gate now also
// requires every flemo screen around the demo to be the active one.

// Longer than a demo rests on either of its screens, so an autoplay that is
// still running makes its next move within it.
const PAST_ANY_REST_MS = 5_000;

const isMoving = (status: string | null) =>
  status === "PUSHING" || status === "POPPING" || status === "REPLACING";

test(
  "a demo plays on the page showing and stops on a page that is covered",
  {
    tag: "@desktop"
  },
  async ({ page }) => {
    // The page's timers are moved on instead of waited out.
    await page.clock.install();
    await page.goto("/docs/morph");
    const figure = page.locator("figure").first();
    await figure.scrollIntoViewIfNeeded();
    const demo = await figure.elementHandle();
    const demoIsMoving = async () => {
      const statuses = await demo!.$$eval("[data-flemo-screen]", (screens) =>
        screens.map((screen) => screen.getAttribute("data-flemo-status"))
      );
      return statuses.some(isMoving);
    };
    const demoMovesWhenItsRestIsOver = async () => {
      await expect.poll(demoIsMoving).toBe(false);
      await page.clock.fastForward(PAST_ANY_REST_MS);
      return demoIsMoving();
    };

    // On the page showing, the same step does start a move, so an answer of
    // false further down is the gate's and not this check's.
    await expect.poll(demoMovesWhenItsRestIsOver).toBe(true);

    await page.getByRole("button", { name: "Layer", exact: true }).click();
    await expect(page).toHaveURL(/\/docs\/layer$/);
    await expect(figure).toBeHidden();
    expect(await demoMovesWhenItsRestIsOver()).toBe(false);
  }
);
