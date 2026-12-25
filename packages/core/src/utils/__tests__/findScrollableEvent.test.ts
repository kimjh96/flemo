import { describe, expect, it } from "vitest";

import findScrollable from "@utils/findScrollable";

describe("findScrollable event-target resolution", () => {
  it("resolves the start element through an event's composedPath", () => {
    const parent = document.createElement("div");
    const child = document.createElement("div");
    parent.appendChild(child);
    document.body.appendChild(parent);
    Object.defineProperty(parent, "scrollHeight", { value: 500 });
    Object.defineProperty(parent, "clientHeight", { value: 100 });

    // Resolved inside the listener: composedPath() is empty once dispatch ends.
    let element: HTMLElement | null = null;
    child.addEventListener("pointerdown", (event) => {
      element = findScrollable(event as unknown as EventTarget, { direction: "y" }).element;
    });
    child.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));

    expect(element).toBe(parent);

    parent.removeChild(child);
    document.body.removeChild(parent);
  });
});
