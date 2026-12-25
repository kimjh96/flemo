import { expect, test } from "@playwright/test";

import { navButton, siteHeader, trackConsoleErrors } from "./helpers/flemo";

test.describe("docs", { tag: "@desktop" }, () => {
  // The sidebar sits outside the docs Router's <Slot>, outside every docs
  // Screen. It once read the page from screen params there, which answered with
  // the page the docs were opened on and never moved, so the highlight is read
  // at every step of the way there and back.
  test("the sidebar turns the page, and Back returns to the previous one", async ({ page }) => {
    const { errors } = trackConsoleErrors(page);
    await page.goto("/docs");

    const sidebar = page.locator("aside");
    const intro = sidebar.getByRole("button", { name: "Introduction" });
    const router = sidebar.getByRole("button", { name: "Router and Route" });

    await expect(page.getByRole("heading", { name: "Introduction", level: 1 })).toBeVisible();
    await expect(intro).toHaveAttribute("aria-current", "page");

    await router.click();
    await expect(page.getByRole("heading", { name: "Router and Route", level: 1 })).toBeVisible();
    await expect(page).toHaveURL(/\/docs\/router$/);
    await expect(router).toHaveAttribute("aria-current", "page");
    await expect(intro).not.toHaveAttribute("aria-current", "page");

    await page.goBack();
    await expect(page.getByRole("heading", { name: "Introduction", level: 1 })).toBeVisible();
    await expect(intro).toHaveAttribute("aria-current", "page");
    await expect(router).not.toHaveAttribute("aria-current", "page");

    expect(errors).toEqual([]);
  });

  // The composed path is a real server route (200, no 404), and the header finds
  // its section from the prefix.
  test("a sub-page opens from its own address with its section highlighted", async ({ page }) => {
    const { errors } = trackConsoleErrors(page);
    await page.goto("/docs/transitions");

    await expect(page.getByRole("heading", { name: "Transitions", level: 1 })).toBeVisible();
    await expect(navButton(page, "Docs")).toHaveAttribute("aria-current", "page");

    expect(errors).toEqual([]);
  });

  // The toggle switches in place and keeps the choice in localStorage, so a
  // refresh stays in it even though the shell strips the locale from the URL.
  test("the language switches on the same page and survives a reload", async ({ page }) => {
    await page.goto("/docs/router");
    const korean = page.getByText("화면 스택 하나와 그 히스토리");
    await expect(korean).toHaveCount(0);

    await siteHeader(page).getByRole("button", { name: "한국어" }).click();
    await expect(page).toHaveURL(/\/docs\/router$/);
    await expect(page.getByRole("heading", { name: "Router and Route", level: 1 })).toBeVisible();
    await expect(korean).toBeVisible();

    await page.reload();
    await expect(korean).toBeVisible();
  });
});
