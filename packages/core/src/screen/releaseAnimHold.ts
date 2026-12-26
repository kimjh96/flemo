import type { Transition } from "@transition/typing";

import { ANIM_HOLD, ANIM_HOLD_ATTR } from "@dom/attributes";

import { resolvePlatformProfile } from "@platform/profile";

export interface ReleaseAnimHoldElements {
  scope: HTMLElement | null;
  sharedTopBar: HTMLElement | null;
  sharedBottomBar: HTMLElement | null;
  decorator: HTMLElement | null;
  /** The screen's outer box, the one whose z-index a park-under lowers. */
  container: HTMLElement | null;
}

export interface ReleaseAnimHoldInput {
  elements: ReleaseAnimHoldElements;
  transition: Transition;
  /** The container's z-index whenever it is not parked under its cover. */
  containerZIndex: number;
  /**
   * The DOM is released from here on. Whatever renders this screen before
   * `reconcile` has run must render the released value.
   */
  markReleased: () => void;
  /**
   * Set the binding's state to released. Without it, the binding's next change
   * to the hold would render from the paused state again.
   */
  reconcile: () => void;
  /** Run an update and commit it to the DOM before returning. */
  commitSync: (update: () => void) => void;
}

/**
 * Release one screen's hold: the moment its transition's clock starts.
 *
 * Call it from the coordinator's release callback, inside the readiness rAF.
 */
export default function releaseAnimHold({
  elements,
  transition,
  containerZIndex,
  markReleased,
  reconcile,
  commitSync
}: ReleaseAnimHoldInput): void {
  // Non-Blink: flip the hold on the DOM SYNCHRONOUSLY, inside the readiness
  // rAF. Routing the release through the binding's state alone hands the
  // attribute write to a later task, and any task that slots in between — a
  // suspense reveal's multi-hundred-ms render — stretches the gap between the
  // compiled clock's anchor (WebKit stamps a new animation with the frame-TOP
  // timestamp of the rendering update that creates it) and its first
  // presentation. That gap IS the swallowed opening: device-video'd as the
  // exiting parallax skipping its 0→30% glide and the entering sheet's first
  // presented frame already deep into the curve. A rAF callback and its own
  // frame's rendering update are ATOMIC — no task can run between them — so
  // flipping here makes clock-start and first paint simultaneous BY
  // CONSTRUCTION: no waits, no heuristics, no after-the-fact correction. The
  // reconcile below brings the binding to the same value; the pair coordinator
  // fires both screens' callbacks in one tick, so the pair still departs on one
  // clock.
  const directFlip = resolvePlatformProfile({
    authoredNativeDriver: transition.driver === "native"
  }).atomicReleaseFlip;

  if (directFlip) {
    for (const element of [
      elements.scope,
      elements.sharedTopBar,
      elements.sharedBottomBar,
      elements.decorator
    ]) {
      if (element?.isConnected && element.getAttribute(ANIM_HOLD_ATTR) !== null) {
        element.setAttribute(ANIM_HOLD_ATTR, ANIM_HOLD.RELEASED);
      }
    }
    // park-under sank the whole screen container beneath its cover; the
    // released transition must surface in the same frame its clock starts, not
    // a commit later. Restore the screen's own stack position rather than
    // clearing the property: the containers are isolated, so `auto` would drop
    // this screen behind every sibling that still carries a number.
    if (elements.container) elements.container.style.zIndex = String(containerZIndex);
    markReleased();
  }

  // Only where the DOM flip already released the hold: hand the reconcile to
  // the NEXT frame so it stops competing with the transition's first present
  // (device-measured: the release-frame drop is PUSH-only, 11/18 vs 0/17 on
  // POP). `markReleased` is what keeps a commit in between from writing the
  // paused value back.
  if (
    directFlip &&
    resolvePlatformProfile().deferReleaseCommit &&
    typeof requestAnimationFrame === "function"
  ) {
    requestAnimationFrame(() => reconcile());
    return;
  }

  // Everywhere else the state must reconcile IN THIS TASK, not "one commit
  // later". Without the flip nothing else releases the attribute, so the commit
  // IS the release. With it, any unrelated commit landing in the
  // flip→reconcile window renders this screen with the STALE held state and
  // writes the paused hold attribute back over the RUNNING animation —
  // trace-proved (2026-08-18): presents kept flowing at 60fps while the pop
  // stood frozen ~250ms mid-transition (cc drawing the same paused pose) until
  // the reconciling commit re-released it; intermittent because it needs an
  // interleaved commit, and pop-biased because the returning screen's arrival
  // re-renders supply one. A synchronous commit closes the window by
  // construction, for every driver.
  commitSync(reconcile);
}
