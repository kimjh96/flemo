import { Activity, useEffect, useState, type ReactNode } from "react";

import { scheduleRelease, settleReleased, type ScreenFreezeMode } from "@flemo/core";

interface ScreenFreezeProps {
  freeze: boolean;
  /**
   * WHY this screen is freezing, which decides whether the hide may wait.
   *
   * Only the JUST-COVERED screen can be re-revealed by a pop, so only its hide
   * can be the one a pop has to undo, and the debounce exists for exactly
   * that round trip. A DEEP screen is never what a pop shows again, so waiting
   * gains it nothing and has a cost: for the length of the wait it is still
   * RENDERING, under whatever is on top of it.
   */
  mode?: ScreenFreezeMode;
  children: ReactNode;
}

// An inactive screen is kept mounted so it preserves its DOM state — scroll
// position, form values, media playback — and restores instantly when shown
// again. React's <Activity> handles this: in "hidden" mode it hides the screen
// (display:none on its host nodes, so the DOM and its scroll offset survive) and
// unmounts its effects, then on "visible" it remounts the effects without losing
// that state. This replaces the manual display:none wrapper and frozen-children
// snapshot with React's built-in offscreen handling.
//
// TWO THINGS, ON TWO CLOCKS. A freeze does two jobs, and only one of them is
// expensive:
//
//   1. stop PAINTING the screen — cheap, and the only one that is visible;
//   2. RELEASE it — unmount its effect tree, drop its boxes, let the raster go.
//
// They were one commit, so the delay that job 2 needs was also delaying job 1:
// a covered screen went on painting for as long as the release was deferred,
// which on a desktop is three seconds. Nothing above it is obliged to be
// opaque, so that was three seconds of a stack showing through itself.
//
// Split, job 1 lands in the commit the screen is marked covered, on every
// platform — `visibility: hidden` on the screen container (ScreenMotion owns
// it; no wrapper is added here, because a node between a screen and its
// siblings is a node the swipe's previous-sibling walk has to climb) removes
// it from paint without removing its boxes or unmounting anything, so it
// cannot cause the re-layout half of the thrash the debounce was measured
// against. Job 2 — this module — keeps its clock. What the user sees is now
// uniform and immediate; what differs by platform is only when the memory
// comes back.
/**
 * Suspends a covered screen's rendering with React's `Activity`, keeping its
 * state and scroll while it stops rendering and laying out.
 *
 * `Screen` decides when to freeze and composes this; an app renders `Screen`.
 * The `freeze` prop is that decision, and `mode` says whether the hide may wait
 * for a pop that might re-reveal this screen.
 */
function ScreenFreeze({ freeze, mode = "deferred", children }: ScreenFreezeProps) {
  const [released, setReleased] = useState(() => settleReleased(freeze));
  // Adjusted in render, so the returning screen wakes in this very commit (same
  // pattern as ScreenMotion's hold release).
  const settled = settleReleased(freeze, released);
  if (settled !== released) setReleased(settled);
  useEffect(
    () => scheduleRelease({ freeze, released, mode }, () => setReleased(true)),
    [freeze, released, mode]
  );
  return <Activity mode={settled ? "hidden" : "visible"}>{children}</Activity>;
}

export default ScreenFreeze;
