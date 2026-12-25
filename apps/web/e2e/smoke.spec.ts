import { expect, test } from "@playwright/test";

import { siteHeader, trackConsoleErrors } from "./helpers/flemo";

// Each promoted shell route renders its first paint with no JS console errors.
const ROUTES = ["/", "/showcase", "/docs"];

test.describe("smoke", () => {
  for (const route of ROUTES) {
    test(`${route} renders without console errors`, async ({ page }) => {
      const { errors } = trackConsoleErrors(page);
      // Network idle, so every script has run and the page has hydrated: that is
      // where a render error would show.
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(siteHeader(page)).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
});
