import { afterEach, expect, it } from "vitest";

import measureScreenSurface from "@screen/measureScreenSurface";

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

it("reads the background a stylesheet gives the screen, not only an inline one", () => {
  const theme = document.createElement("style");
  theme.textContent = ".surface { background-color: rgb(255, 255, 255); }";
  document.head.appendChild(theme);
  const scope = document.createElement("div");
  document.body.appendChild(scope);
  expect(measureScreenSurface(scope)).toEqual({ opaqueBackground: false });

  scope.className = "surface";

  expect(measureScreenSurface(scope)).toEqual({ opaqueBackground: true });
});
