import { expect, test } from "@playwright/test";

// The 404 localizes by the URL prefix, not just the cookie/browser language: a
// fresh context (no NEXT_LOCALE cookie) on /ko still gets Korean.
test("a 404 localizes by URL prefix", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/this-page-does-not-exist");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();

  await page.goto("/ko/this-page-does-not-exist");
  await expect(page.getByRole("heading", { name: "찾는 페이지가 없어요" })).toBeVisible();
});
