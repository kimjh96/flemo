import type { History } from "@history/store";

import type { TransitionName } from "@transition/typing";

// A history entry plus its render-position metadata. Everything the renderer
// needs to place a screen EXCEPT `routePath`, which a binding resolves from its
// own route declarations (React children, etc.).
export interface ScreenSelection extends History {
  isActive: boolean;
  isRoot: boolean;
  isPrev: boolean;
  zIndex: number;
  prevTransitionName: TransitionName;
  /**
   * What a binding keys the mounted screen on. Not the id: a hydration seed takes
   * its browser entry's id while it is mounted, and keyed on that it would mount
   * again (see History.renderKey).
   */
  screenKey: string;
}

// Pure derivation of which screens mount and how they stack, from the history
// stack + current index. Framework-neutral: a binding maps the result to its
// own screen elements. `transitionName` is the active top's (every screen in a
// transition shares it), `prevTransitionName` the screen below the top's.
//
// `covered` is the `isPrev` of the screen ENCLOSING this Router, when it is
// nested. While that screen rests deep in its own stack, this Router's whole
// subtree is covered, its own top included, so the resting flag composes down.
// Without this, a deep outer screen's inner-active decorator and parts kept
// following the outer navigation's status flips: measured in the playground, one
// push at depth ~10 flipped ten covered decorators through PUSHING→COMPLETED.
export default function createScreenSelector(
  histories: History[],
  index: number,
  covered = false
): ScreenSelection[] {
  return histories.map((history, zIndex) => ({
    ...history,
    isActive: zIndex === index,
    isRoot: zIndex === 0,
    isPrev: covered || zIndex < index - 1,
    zIndex,
    transitionName: histories[index].transitionName,
    prevTransitionName: histories[index - 1]?.transitionName,
    screenKey: history.renderKey ?? history.id
  }));
}
