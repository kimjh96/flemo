import { expect, test } from "@playwright/test";

// DEVTOOLS MUST NOT REACH A VISITOR.
//
// The package resolves `@flemo/devtools/react` to a component that renders null
// under the `production` export condition, and this suite runs against
// `next build && next start` — so this is that promise, checked on the real
// output rather than trusted.
//
// It is checked because it has been broken. Devtools strings were found in a
// production chunk of this site once before (PR #271), and again while the
// on-device readout was being added: reaching for `@flemo/devtools/force` to
// make the instrument exist in a production build put the real panel and
// readout straight back into a public chunk. The specifier survives whatever
// guard is wrapped around it — `NEXT_PUBLIC_*` is only substituted when it is
// SET, so an unset flag folds nothing away.
//
// The shell mounts `<FlemoDevtools />` unconditionally and outside the <Slot>,
// which is the whole point of the component: there is no guard for a consumer
// to get wrong, and this test is what says so.
// The attribute every devtools panel carries. Its name is a string in the
// package, so it survives minifying and marks the code that draws one.
const DEVTOOLS_PANEL_ATTR = "data-flemo-devtools-panel";

test("no route loads the devtools or mounts them", { tag: "@desktop" }, async ({ page }) => {
  // Read from the scripts as well as the page: a chunk that carries the panel
  // has already reached the visitor, whether or not anything mounted it.
  const scripts: Promise<string>[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") scripts.push(response.text());
  });

  // `?devtools=on` was the playground's opt-in and is retired. It is driven here
  // because a dead flag coming back to life would be a way into a public chunk.
  for (const route of ["/en", "/en/playground?devtools=on"]) {
    scripts.length = 0;
    // Network idle, so a lazy import has landed before it is said not to exist.
    await page.goto(route, { waitUntil: "networkidle" });

    const sources = await Promise.all(scripts);
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.filter((source) => source.includes(DEVTOOLS_PANEL_ATTR))).toEqual([]);
    await expect(page.locator(`[${DEVTOOLS_PANEL_ATTR}]`)).toHaveCount(0);
  }
});
