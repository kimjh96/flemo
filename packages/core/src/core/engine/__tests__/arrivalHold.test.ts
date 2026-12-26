// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

import createArrivalHold, { HELD_ARRIVAL_ATTR } from "@core/engine/arrivalHold";

// MutationObserver delivers on a microtask checkpoint; a macrotask hop is the
// portable way to await it (covers the observer's own follow-up records too).
const observerFlush = () => new Promise((resolve) => setTimeout(resolve, 0));

const buildScreen = () => {
  const scope = document.createElement("div");
  const section = document.createElement("section");
  const skeleton = document.createElement("div");
  skeleton.className = "skeleton";
  const trailing = document.createElement("footer");
  section.appendChild(skeleton);
  section.appendChild(trailing);
  scope.appendChild(section);
  document.body.appendChild(scope);
  return { scope, section, skeleton, trailing };
};

describe("createArrivalHold", () => {
  it("degrades to a noop where MutationObserver is unavailable (SSR)", () => {
    const original = globalThis.MutationObserver;
    vi.stubGlobal("MutationObserver", undefined);
    try {
      const scope = document.createElement("div");
      const release = createArrivalHold(scope);
      expect(() => release()).not.toThrow();
    } finally {
      vi.stubGlobal("MutationObserver", original);
    }
  });

  it("does not hold a morph coming home from the transition layer", async () => {
    // A shared element landing is not an arrival — it is the landing itself,
    // and holding it there IS the blink the hold exists to prevent.
    const { scope, section } = buildScreen();
    const release = createArrivalHold(scope);

    const landing = document.createElement("div");
    landing.setAttribute("data-flemo-morph", "enter");
    section.appendChild(landing);
    await observerFlush();

    expect(landing.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(false);
    release();
    scope.remove();
  });

  it("ignores comment-node removals inside a swap batch", async () => {
    const { scope, section, skeleton } = buildScreen();
    const comment = document.createComment("marker");
    section.appendChild(comment);
    const release = createArrivalHold(scope);

    const content = document.createElement("article");
    section.removeChild(comment);
    section.replaceChild(content, skeleton);
    await observerFlush();

    // The comment is neither Element nor Text: never parked.
    expect(comment.parentNode).toBe(null);
    expect(skeleton.parentNode).toBe(section);
    release();
    scope.remove();
  });

  it("leaves a held image's style channel to the image hold", async () => {
    const { scope, section } = buildScreen();
    const img = document.createElement("img");
    // The image reveal hold owns this element's inline display.
    img.setAttribute("data-flemo-img-hold", "");
    img.style.display = "none";
    section.appendChild(img);
    const release = createArrivalHold(scope);

    // The image hold's own restore lands mid-transition. If the freeze captured
    // it, the release would replay display:none with no owner left to undo
    // it — live-reproduced as orphaned blank avatars after a pop.
    img.style.display = "";
    await observerFlush();

    // MID-TRANSITION is where it shows: an in-place freeze would have written
    // display:none straight back, undoing the hold's own restore.
    expect(img.style.display).toBe("");
    release();
    expect(img.style.display).toBe("");
    expect(img.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(false);
    scope.remove();
  });

  it("treats a same-value in-place write as glass-neutral", async () => {
    const { scope, section } = buildScreen();
    const label = document.createElement("span");
    label.textContent = "same";
    section.appendChild(label);
    const release = createArrivalHold(scope);

    label.firstChild!.nodeValue = "same";
    await observerFlush();
    expect(label.textContent).toBe("same");

    release();
    expect(label.textContent).toBe("same");
    scope.remove();
  });

  it("reverts a freshly ADDED attribute and replays it at release", async () => {
    const { scope, section } = buildScreen();
    const chip = document.createElement("div");
    section.appendChild(chip);
    const release = createArrivalHold(scope);

    chip.setAttribute("aria-busy", "true");
    await observerFlush();
    // On glass the attribute never existed mid-transition.
    expect(chip.hasAttribute("aria-busy")).toBe(false);

    release();
    expect(chip.getAttribute("aria-busy")).toBe("true");
    scope.remove();
  });

  it("reverts a mid-transition attribute REMOVAL and replays it at release", async () => {
    const { scope, section } = buildScreen();
    const chip = document.createElement("div");
    chip.setAttribute("aria-label", "kept");
    section.appendChild(chip);
    const release = createArrivalHold(scope);

    chip.removeAttribute("aria-label");
    await observerFlush();
    expect(chip.getAttribute("aria-label")).toBe("kept");

    release();
    expect(chip.hasAttribute("aria-label")).toBe(false);
    scope.remove();
  });

  it("freezes multiple attributes of one element in one batch", async () => {
    const { scope, section } = buildScreen();
    const chip = document.createElement("div");
    chip.className = "a";
    chip.setAttribute("aria-label", "one");
    section.appendChild(chip);
    const release = createArrivalHold(scope);

    chip.className = "b";
    chip.setAttribute("aria-label", "two");
    await observerFlush();
    expect(chip.className).toBe("a");
    expect(chip.getAttribute("aria-label")).toBe("one");

    release();
    expect(chip.className).toBe("b");
    expect(chip.getAttribute("aria-label")).toBe("two");
    scope.remove();
  });

  it("skips in-place freezing for elements detached within the batch", async () => {
    const { scope, section } = buildScreen();
    const chip = document.createElement("div");
    chip.className = "a";
    section.appendChild(chip);
    const release = createArrivalHold(scope);

    chip.className = "b";
    chip.remove();
    await observerFlush();
    // Detached before delivery: nothing to keep on glass.
    expect(chip.className).toBe("b");
    release();
    scope.remove();
  });

  it("never re-parks a parked departure removed by a third party", async () => {
    const { scope, section, skeleton } = buildScreen();
    const release = createArrivalHold(scope);

    const content = document.createElement("article");
    section.replaceChild(content, skeleton);
    await observerFlush();
    expect(skeleton.parentNode).toBe(section);

    // Something outside the hold rips the zombie out: it must stay out.
    section.removeChild(skeleton);
    await observerFlush();
    expect(skeleton.parentNode).toBe(null);

    release();
    scope.remove();
  });

  it("parks a mid-transition swap in place and reflects it in one commit on release", async () => {
    const { scope, section, skeleton, trailing } = buildScreen();
    const release = createArrivalHold(scope);

    const content = document.createElement("article");
    section.replaceChild(content, skeleton);
    await observerFlush();

    // On glass nothing changed: the departed skeleton is back — anchored to
    // the held arrival's exact position, ahead of the trailing sibling — and
    // the arrival carries the hold attribute (display: none via the sheet).
    expect(content.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(true);
    expect(skeleton.parentNode).toBe(section);
    expect(skeleton.nextSibling).toBe(content);
    expect(content.nextSibling).toBe(trailing);

    release();

    // One commit at rest: skeleton gone, arrival revealed.
    expect(skeleton.parentNode).toBe(null);
    expect(content.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(false);
    expect(content.parentNode).toBe(section);
    scope.remove();
  });

  it("parks split remove+insert records of one batch as a single swap", async () => {
    const { scope, section, skeleton, trailing } = buildScreen();
    const release = createArrivalHold(scope);

    // React's commit order: deletions first, insertions after — separate
    // records, one microtask batch.
    const content = document.createElement("article");
    section.removeChild(skeleton);
    section.insertBefore(content, trailing);
    await observerFlush();

    expect(content.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(true);
    expect(skeleton.parentNode).toBe(section);
    expect(skeleton.nextSibling).toBe(content);

    release();
    expect(skeleton.parentNode).toBe(null);
    expect(content.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(false);
    scope.remove();
  });

  it("reflects removal-only mutations live (a closing overlay must close)", async () => {
    const { scope, section } = buildScreen();
    const overlay = document.createElement("div");
    overlay.className = "backdrop";
    scope.appendChild(overlay);
    const release = createArrivalHold(scope);

    scope.removeChild(overlay);
    await observerFlush();

    // Not a swap: nothing added on that parent in the batch. The overlay
    // stays gone instead of haunting the moving screen.
    expect(overlay.parentNode).toBe(null);

    release();
    expect(section.parentNode).toBe(scope);
    scope.remove();
  });

  it("does not re-hold its own parked re-insertions", async () => {
    const { scope, section, skeleton } = buildScreen();
    const release = createArrivalHold(scope);

    const content = document.createElement("article");
    section.replaceChild(content, skeleton);
    await observerFlush();
    await observerFlush();

    // The parked departure must never be treated as a consumer arrival.
    expect(skeleton.parentNode).toBe(section);
    expect(skeleton.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(false);

    release();
    expect(skeleton.parentNode).toBe(null);
    scope.remove();
  });

  it("drops a held arrival that is replaced again before landing", async () => {
    const { scope, section, skeleton } = buildScreen();
    const release = createArrivalHold(scope);

    const first = document.createElement("article");
    section.replaceChild(first, skeleton);
    await observerFlush();

    const second = document.createElement("article");
    section.replaceChild(second, first);
    await observerFlush();

    // `first` was never visible: it leaves tracking without being parked.
    expect(first.parentNode).toBe(null);
    expect(first.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(false);
    expect(second.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(true);
    expect(skeleton.parentNode).toBe(section);

    release();
    expect(skeleton.parentNode).toBe(null);
    expect(second.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(false);
    scope.remove();
  });

  it("parks departed text nodes that are part of a swap", async () => {
    const { scope, section, trailing } = buildScreen();
    const text = document.createTextNode("loading");
    section.insertBefore(text, trailing);
    const release = createArrivalHold(scope);

    const content = document.createElement("article");
    section.removeChild(text);
    section.insertBefore(content, trailing);
    await observerFlush();

    expect(text.parentNode).toBe(section);
    expect(content.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(true);

    release();
    expect(text.parentNode).toBe(null);
    scope.remove();
  });

  it("parks a trailing removal-only batch when the parent already holds an arrival", async () => {
    const { scope, section, skeleton } = buildScreen();
    const release = createArrivalHold(scope);

    // Stage 1: content arrives (held). React's staged Suspense reveal removes
    // the fallback a commit LATER, as a removal-only batch.
    const content = document.createElement("article");
    section.insertBefore(content, skeleton);
    await observerFlush();
    expect(content.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(true);

    section.removeChild(skeleton);
    await observerFlush();

    // The fallback stays on glass: its parent holds an invisible arrival, so
    // this removal is part of the staged swap, not a closing overlay.
    expect(skeleton.parentNode).toBe(section);

    release();
    expect(skeleton.parentNode).toBe(null);
    expect(content.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(false);
    scope.remove();
  });

  it("reverts an in-place text write mid-transition and replays it at release", async () => {
    const { scope, section } = buildScreen();
    const label = document.createElement("span");
    label.textContent = "63";
    section.appendChild(label);
    const release = createArrivalHold(scope);

    label.firstChild!.nodeValue = "64";
    await observerFlush();
    // On glass the pre-transition value survives the whole transition.
    expect(label.textContent).toBe("63");

    label.firstChild!.nodeValue = "65";
    await observerFlush();
    expect(label.textContent).toBe("63");

    release();
    // The release converges on what React last wrote.
    expect(label.textContent).toBe("65");
    scope.remove();
  });

  it("keeps glass stable across multiple same-batch writes and echoes", async () => {
    const { scope, section } = buildScreen();
    const label = document.createElement("span");
    label.textContent = "A";
    section.appendChild(label);
    const release = createArrivalHold(scope);

    // Two writes in ONE batch: the echo of the revert must not be mistaken
    // for a consumer write on the next delivery.
    label.firstChild!.nodeValue = "B";
    label.firstChild!.nodeValue = "C";
    await observerFlush();
    expect(label.textContent).toBe("A");
    await observerFlush();
    expect(label.textContent).toBe("A");

    release();
    expect(label.textContent).toBe("C");
    scope.remove();
  });

  it("reverts and replays attribute writes, letting data-flemo-* flow live", async () => {
    const { scope, section } = buildScreen();
    const chip = document.createElement("div");
    chip.className = "idle";
    section.appendChild(chip);
    const release = createArrivalHold(scope);

    chip.className = "active";
    chip.setAttribute("data-flemo-status", "PUSHING");
    await observerFlush();
    expect(chip.className).toBe("idle");
    expect(chip.getAttribute("data-flemo-status")).toBe("PUSHING");

    release();
    expect(chip.className).toBe("active");
    scope.remove();
  });

  it("keeps the latest value when a consumer converges back to the glass value", async () => {
    const { scope, section } = buildScreen();
    const label = document.createElement("span");
    label.textContent = "A";
    section.appendChild(label);
    const release = createArrivalHold(scope);

    label.firstChild!.nodeValue = "B";
    await observerFlush();
    await observerFlush();
    label.firstChild!.nodeValue = "A";
    await observerFlush();
    await observerFlush();

    release();
    expect(label.textContent).toBe("A");
    scope.remove();
  });

  it("exempts the scope element and <Part> elements from the in-place freeze", async () => {
    const { scope, section } = buildScreen();
    const part = document.createElement("div");
    part.setAttribute("data-flemo-part-name", "bar");
    const partLabel = document.createElement("span");
    partLabel.textContent = "p1";
    part.appendChild(partLabel);
    section.appendChild(part);
    const release = createArrivalHold(scope);

    scope.setAttribute("style", "transform: none");
    partLabel.firstChild!.nodeValue = "p2";
    await observerFlush();
    expect(scope.getAttribute("style")).toBe("transform: none");
    expect(part.textContent).toBe("p2");

    release();
    scope.remove();
  });

  it("lets a held arrival's subtree mutate freely (it is invisible anyway)", async () => {
    const { scope, section, skeleton } = buildScreen();
    const release = createArrivalHold(scope);

    const content = document.createElement("article");
    const inner = document.createElement("span");
    inner.textContent = "v1";
    content.appendChild(inner);
    section.replaceChild(content, skeleton);
    await observerFlush();
    expect(content.hasAttribute(HELD_ARRIVAL_ATTR)).toBe(true);

    inner.firstChild!.nodeValue = "v2";
    await observerFlush();
    expect(inner.textContent).toBe("v2");

    release();
    expect(inner.textContent).toBe("v2");
    scope.remove();
  });

  it("skips parking a swap whose target detached within the same batch", async () => {
    const { scope, section, skeleton } = buildScreen();
    const release = createArrivalHold(scope);

    // Swap + ancestor removal in one batch: the child-level swap must not be
    // re-parked into the disconnected subtree; the section's own removal is
    // removal-only at scope level and reflects live.
    const content = document.createElement("article");
    section.replaceChild(content, skeleton);
    scope.removeChild(section);
    await observerFlush();

    expect(skeleton.parentNode).toBe(null);
    release();
    scope.remove();
  });

  // React's Suspense calls, on the element it hides (react-dom hideInstance /
  // unhideInstance).
  const suspenseHide = (element: HTMLElement) =>
    element.style.setProperty("display", "none", "important");
  const suspenseReveal = (element: HTMLElement, display = "") => {
    element.style.display = display;
  };

  const buildBox = (style?: string) => {
    const { scope, section } = buildScreen();
    const box = document.createElement("div");
    if (style) box.setAttribute("style", style);
    section.appendChild(box);
    return { scope, box };
  };

  it.each([
    ["no inline style", undefined, ""],
    ["an inline display", "display: flex;", "flex"],
    ["another inline property", "color: red;", ""]
  ])("ends revealed after a Suspense hide and reveal, with %s", async (_, style, display) => {
    const { scope, box } = buildBox(style);
    const release = createArrivalHold(scope);

    suspenseHide(box);
    await observerFlush();
    // The hide itself is still held.
    expect(box.getAttribute("style")).toBe(style ?? null);

    suspenseReveal(box, display);
    await observerFlush();
    expect(box.getAttribute("style") ?? "").toBe(style ?? "");

    release();
    expect(box.getAttribute("style") ?? "").toBe(style ?? "");
    scope.remove();
  });

  it("ends hidden when the content suspends again after a reveal", async () => {
    const { scope, box } = buildBox();
    const release = createArrivalHold(scope);

    suspenseHide(box);
    await observerFlush();
    suspenseReveal(box);
    await observerFlush();
    suspenseHide(box);
    await observerFlush();
    expect(box.style.display).toBe("none");
    await observerFlush();
    expect(box.getAttribute("style") ?? "").toBe("");

    release();
    expect(box.style.display).toBe("none");
    scope.remove();
  });

  it("keeps a reveal made in the same task as the release", async () => {
    const { scope, box } = buildBox();
    const release = createArrivalHold(scope);

    suspenseHide(box);
    await observerFlush();
    suspenseReveal(box);
    // A second reach in the same task must not bring the hide back.
    box.style.color = "red";
    release();

    expect(box.getAttribute("style")).toBe("color: red;");
    scope.remove();
  });

  it("accumulates inline property writes made across deliveries", async () => {
    const { scope, box } = buildBox("color: red;");
    const release = createArrivalHold(scope);

    box.style.opacity = "0.5";
    await observerFlush();
    box.style.width = "10px";
    await observerFlush();
    expect(box.getAttribute("style")).toBe("color: red;");

    release();
    expect(box.getAttribute("style")).toBe("color: red; opacity: 0.5; width: 10px;");
    scope.remove();
  });

  it.each([
    [
      "setProperty",
      (box: HTMLElement) => box.style.setProperty("width", "10px"),
      "color: red; opacity: 0.5; width: 10px;"
    ],
    ["removeProperty", (box: HTMLElement) => box.style.removeProperty("opacity"), "color: red;"],
    [
      "a property after setAttribute in the same task",
      (box: HTMLElement) => {
        box.setAttribute("style", "top: 1px;");
        box.style.width = "10px";
      },
      "top: 1px; width: 10px;"
    ]
  ])("writes on the app's own latest value through %s", async (_, write, landed) => {
    const { scope, box } = buildBox("color: red;");
    const release = createArrivalHold(scope);

    box.style.opacity = "0.5";
    await observerFlush();
    write(box);
    await observerFlush();
    expect(box.getAttribute("style")).toBe("color: red;");

    release();
    expect(box.getAttribute("style")).toBe(landed);
    scope.remove();
  });

  // An app's own style observer hears the hold's reverts too. Anything the
  // hold writes in answer to that observer comes back to it, forever, inside
  // one microtask checkpoint: the page freezes (#599).
  it.each([
    [
      "reads the style",
      (box: HTMLElement) => expect(box.style.getPropertyValue("--h")).toBe("2px")
    ],
    ["writes what is already there", (box: HTMLElement) => (box.style.color = "red")],
    ["removes what is not there", (box: HTMLElement) => box.style.removeProperty("top")]
  ])("notifies an app observer once when it %s", async (_, react) => {
    const { scope, box } = buildBox("color: red; --h: 1px;");
    const release = createArrivalHold(scope);
    // Ends the loop so a failure reports instead of hanging the run. Any count
    // above the expected one would do.
    const LOOP_CAP = 20;
    let calls = 0;
    const observer = new MutationObserver(() => {
      calls += 1;
      if (calls === LOOP_CAP) observer.disconnect();
      react(box);
    });
    observer.observe(box, { attributeFilter: ["style"] });

    box.style.setProperty("--h", "2px");
    await observerFlush();

    expect(calls).toBe(1);
    expect(box.getAttribute("style")).toBe("color: red; --h: 1px;");
    observer.disconnect();
    release();
    expect(box.getAttribute("style")).toBe("color: red; --h: 2px;");
    scope.remove();
  });

  it("keeps the style object the platform's own while it is held", async () => {
    const { scope, box } = buildBox("color: red;");
    const cached = box.style;
    const release = createArrivalHold(scope);

    box.style.opacity = "0.5";
    await observerFlush();

    expect(box.style).toBe(cached);
    expect(box.style).toBeInstanceOf(CSSStyleDeclaration);
    expect("color" in box.style).toBe(true);
    const { getPropertyValue } = CSSStyleDeclaration.prototype;
    expect(getPropertyValue.call(box.style, "color")).toBe("red");
    // A reference from before the hold writes on the app's latest value too.
    cached.width = "10px";
    await observerFlush();
    release();
    expect(box.getAttribute("style")).toBe("color: red; opacity: 0.5; width: 10px;");
    scope.remove();
  });

  it("reads back a write made earlier in the same task", async () => {
    const { scope, box } = buildBox("color: red;");
    const release = createArrivalHold(scope);

    box.style.opacity = "0.5";
    await observerFlush();
    // A listing reports what is on screen, and its count and entries agree.
    expect(box.style.length).toBe(1);
    expect(box.style.item(0)).toBe("color");
    box.style.width = "10px";
    expect(box.style.width).toBe("10px");
    expect(box.style.getPropertyValue("opacity")).toBe("0.5");

    release();
    scope.remove();
  });

  it("drops the whole style removed right after a write", async () => {
    const { scope, box } = buildBox("color: red;");
    const release = createArrivalHold(scope);

    box.style.opacity = "0.5";
    await observerFlush();
    box.style.width = "10px";
    box.removeAttribute("style");
    await observerFlush();
    expect(box.getAttribute("style")).toBe("color: red;");

    release();
    expect(box.hasAttribute("style")).toBe(false);
    scope.remove();
  });

  it("holds a whole-declaration assignment and lands on it", async () => {
    const { scope, box } = buildBox("color: red;");
    const release = createArrivalHold(scope);

    box.style.opacity = "0.5";
    await observerFlush();
    (box as unknown as { style: string }).style = "width: 10px;";
    await observerFlush();
    expect(box.getAttribute("style")).toBe("color: red;");

    release();
    expect(box.getAttribute("style")).toBe("width: 10px;");
    scope.remove();
  });

  it.each([
    ["an HTML element", () => document.createElement("button"), "tabIndex"],
    [
      "an SVG element",
      () => document.createElementNS("http://www.w3.org/2000/svg", "svg"),
      "viewBox"
    ]
  ])("drops an attribute added and removed mid-transition on %s", async (_, create, name) => {
    const { scope, section } = buildScreen();
    const element = create();
    section.appendChild(element);
    const release = createArrivalHold(scope);

    element.setAttribute(name, "0");
    await observerFlush();
    expect(element.hasAttribute(name)).toBe(false);
    element.removeAttribute(name);
    await observerFlush();

    release();
    expect(element.hasAttribute(name)).toBe(false);
    scope.remove();
  });

  it("leaves an image the image hold took over with what it shows", async () => {
    const { scope, section } = buildScreen();
    const img = document.createElement("img");
    section.appendChild(img);
    const release = createArrivalHold(scope);

    img.style.opacity = "0.5";
    await observerFlush();
    img.setAttribute("data-flemo-img-hold", "");
    img.style.display = "none";
    await observerFlush();
    expect(img.getAttribute("style")).toBe("opacity: 0.5; display: none;");

    release();
    expect(img.getAttribute("style")).toBe("opacity: 0.5; display: none;");
    scope.remove();
  });

  it("hands the element back untouched at release", async () => {
    const { scope, box } = buildBox();
    const release = createArrivalHold(scope);
    // Compared as booleans: printing the bare prototype on a failure throws.
    const native = Object.getPrototypeOf(box.style);
    const isNative = () => Object.getPrototypeOf(box.style) === native;

    box.style.opacity = "0.5";
    await observerFlush();
    expect(isNative()).toBe(false);

    release();
    expect(isNative()).toBe(true);
    expect(Object.hasOwn(box, "removeAttribute")).toBe(false);
    scope.remove();
  });

  const buildList = (...names: string[]) => {
    const { scope, section } = buildScreen();
    const list = document.createElement("ul");
    const items = Object.fromEntries(
      names.map((name) => {
        const item = document.createElement("li");
        item.textContent = name;
        list.appendChild(item);
        return [name, item];
      })
    );
    section.appendChild(list);
    return { scope, section, list, items };
  };
  const isHeld = (element: Element) => element.hasAttribute(HELD_ARRIVAL_ATTR);

  it("lets a reorder through live and loses no item at release", async () => {
    const { scope, list, items } = buildList("a", "b", "c");
    const release = createArrivalHold(scope);

    // React's commit for [a, b, c] -> [c, a, b]: it moves a and b.
    list.appendChild(items.a);
    list.appendChild(items.b);
    await observerFlush();
    expect(list.textContent).toBe("cab");
    expect(Object.values(items).some(isHeld)).toBe(false);

    release();
    expect(list.textContent).toBe("cab");
    scope.remove();
  });

  it("keeps a reorder made in the same task as the release", () => {
    const { scope, list, items } = buildList("a", "b", "c");
    const release = createArrivalHold(scope);

    list.appendChild(items.a);
    release();

    expect(list.textContent).toBe("bca");
    expect(isHeld(items.a)).toBe(false);
    scope.remove();
  });

  it("does not take a move for the arrival that makes a removal a swap", async () => {
    const { scope, list, items } = buildList("a", "b", "c");
    const release = createArrivalHold(scope);

    items.b.remove();
    list.appendChild(items.a);
    await observerFlush();
    expect(list.textContent).toBe("ca");

    release();
    expect(list.textContent).toBe("ca");
    scope.remove();
  });

  it("still holds the swap that shares a commit with a move", async () => {
    const { scope, list, items } = buildList("a", "b", "c");
    const release = createArrivalHold(scope);

    // [a, b, c] -> [c, d, a]
    const added = document.createElement("li");
    added.textContent = "d";
    items.b.remove();
    list.appendChild(added);
    list.appendChild(items.a);
    await observerFlush();
    expect(list.textContent).toBe("cbda");
    expect(isHeld(added)).toBe(true);

    release();
    expect(list.textContent).toBe("cda");
    expect(isHeld(added)).toBe(false);
    scope.remove();
  });

  it("parks an item once when it moves and then leaves in one commit", async () => {
    const { scope, list, items } = buildList("a", "b");
    const release = createArrivalHold(scope);

    const added = document.createElement("li");
    added.textContent = "c";
    list.appendChild(items.a);
    items.a.remove();
    list.appendChild(added);
    await observerFlush();
    expect(list.textContent).toBe("bac");

    release();
    expect(list.textContent).toBe("bc");
    scope.remove();
  });

  it("keeps a moved text node", async () => {
    const { scope, section, skeleton } = buildScreen();
    const text = document.createTextNode("label");
    section.insertBefore(text, skeleton);
    const release = createArrivalHold(scope);

    const content = document.createElement("article");
    section.appendChild(content);
    section.appendChild(text);
    await observerFlush();
    release();

    expect(section.lastChild).toBe(text);
    expect(content.nextSibling).toBe(text);
    scope.remove();
  });

  it("leaves a node the app moved out of the screen where the app put it", async () => {
    const { scope, section, skeleton } = buildScreen();
    const outside = document.createElement("div");
    document.body.appendChild(outside);
    const release = createArrivalHold(scope);

    outside.appendChild(skeleton);
    section.appendChild(document.createElement("article"));
    await observerFlush();
    expect(skeleton.parentNode).toBe(outside);

    release();
    expect(skeleton.parentNode).toBe(outside);
    scope.remove();
    outside.remove();
  });

  it("gives a parked node back when the app inserts it again", async () => {
    const { scope, section, skeleton } = buildScreen();
    const release = createArrivalHold(scope);

    section.replaceChild(document.createElement("article"), skeleton);
    await observerFlush();
    expect(skeleton.parentNode).toBe(section);

    section.appendChild(skeleton);
    await observerFlush();
    expect(isHeld(skeleton)).toBe(false);

    release();
    expect(section.lastChild).toBe(skeleton);
    scope.remove();
  });

  it("keeps a held arrival held when it moves", async () => {
    const { scope, list, items } = buildList("a", "b");
    const release = createArrivalHold(scope);

    const added = document.createElement("li");
    added.textContent = "c";
    list.appendChild(added);
    await observerFlush();
    list.insertBefore(added, items.a);
    await observerFlush();
    expect(isHeld(added)).toBe(true);

    release();
    expect(isHeld(added)).toBe(false);
    expect(list.textContent).toBe("cab");
    scope.remove();
  });

  it("holds a node that moves out of a held arrival, since it was never visible", async () => {
    const { scope, section } = buildScreen();
    const release = createArrivalHold(scope);

    const content = document.createElement("article");
    const inner = document.createElement("span");
    content.appendChild(inner);
    section.appendChild(content);
    await observerFlush();
    section.appendChild(inner);
    await observerFlush();
    expect(isHeld(inner)).toBe(true);

    release();
    expect(isHeld(inner)).toBe(false);
    expect(section.lastChild).toBe(inner);
    scope.remove();
  });
});
