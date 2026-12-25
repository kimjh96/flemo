import { render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { createTransition, decoratorMap, transitionMap } from "@flemo/core";

import useTransitionStyles from "@transition/styles";

declare module "@flemo/core" {
  interface RegisterTransition {
    "uts-fade": "uts-fade";
  }
}

const fade = createTransition({
  name: "uts-fade",
  initial: { opacity: 0 },
  idle: { value: { opacity: 1 }, options: { duration: 0 } },
  enter: { value: { opacity: 1 }, options: { duration: 0.3 } },
  enterBack: { value: { opacity: 0 }, options: { duration: 0.3 } },
  exit: { value: { opacity: 0 }, options: { duration: 0.3 } },
  exitBack: { value: { opacity: 1 }, options: { duration: 0.3 } }
});

function Host({
  transitions = [],
  decorators = []
}: {
  transitions?: Parameters<typeof useTransitionStyles>[0];
  decorators?: Parameters<typeof useTransitionStyles>[1];
}) {
  useTransitionStyles(transitions, decorators);
  return <span data-testid="host" />;
}

const styleTag = () => document.head.querySelector<HTMLStyleElement>("style[data-flemo]");

afterEach(() => {
  // Clean up any leftover transitionMap entries from previous tests so the
  // global registry doesn't accumulate.
  transitionMap.delete("uts-fade");
  decoratorMap.clear();
  // Reinstall the four built-in transition presets that decorator.test.ts
  // relies on. (Easier than freezing the map.)
  styleTag()?.remove();
});

describe("useTransitionStyles", () => {
  it("injects a <style data-flemo> tag on mount", () => {
    render(<Host transitions={[fade]} />);
    const tag = styleTag();
    expect(tag).not.toBeNull();
    expect(tag?.textContent).toContain("@keyframes flemo-screen-uts-fade-PUSHING-true");
    expect(tag?.textContent).toContain("opacity");
  });

  it("removes the transition from transitionMap on unmount and rewrites the style tag", () => {
    const { unmount } = render(<Host transitions={[fade]} />);
    expect(transitionMap.get("uts-fade")).toBe(fade);
    unmount();
    expect(transitionMap.get("uts-fade")).toBeUndefined();
    // Style tag's content no longer includes the unmounted transition.
    const tag = styleTag();
    expect(tag?.textContent ?? "").not.toContain("uts-fade");
  });
});
