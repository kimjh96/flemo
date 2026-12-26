import type { NavigateStatus } from "@navigate/store";

import resolveAnimHold, { parkSurvivesRelease } from "@screen/resolveAnimHold";

import type { AnimHoldValue } from "@dom/attributes";
import type { ScreenSurface } from "@screen/store";

/**
 * Which hold the binding's state was last set for, and whether it has been
 * released. The binding keeps this one as rendered state, because its change is
 * what commits the release; everything else about a hold lives in ScreenHold.
 */
export interface AnimRelease {
  key: string | null;
  released: boolean;
}

export interface ScreenHoldInput {
  /** The hold this render asks for (see animHoldKey), or null at rest. */
  holdKey: string | null;
  /** The binding's rendered state as this render reads it. */
  release: AnimRelease;
  /** Whether the screen is frozen in this render (see computeScreenFreeze). */
  isFrozen: boolean;
  isActive: boolean;
  status: NavigateStatus;
  /**
   * The surface of the partner screen, which covers this one. Undefined while it
   * is unmeasured, and that counts as see-through.
   */
  partnerSurface: ScreenSurface | undefined;
}

export interface ScreenHoldRender {
  /**
   * The state to render from. A different object from the one passed in means a
   * new hold: set it DURING the render, so the hold and the status attribute
   * land in one commit.
   */
  release: AnimRelease;
  held: boolean;
  /**
   * Stamped by the binding rather than written by core: the hold and the status
   * have to reach the DOM in one commit, or a paused rule misses a frame.
   */
  attribute: AnimHoldValue;
  /**
   * Whether the head that follows this hold should carry the park pose instead
   * of the authored from-pose (see PARK_HEAD_ATTR).
   */
  parkHead: boolean;
  /**
   * Whether the screen is mounting into the transition it is holding for. A
   * screen pushed onto the stack mounts already holding and does not rest until
   * that transition lands; every other participant was at rest a moment ago.
   */
  mounting: boolean;
}

export interface ScreenHold {
  /**
   * Take one render and answer how it holds.
   *
   * Call it in the render itself, never in an effect: a hidden screen's effects
   * are disconnected, so an effect would never see the frozen render that the
   * decode wait depends on.
   */
  render: (input: ScreenHoldInput) => ScreenHoldRender;
  /**
   * Whether the current hold waits for images to decode. True only for a screen
   * that was frozen just before the transition: only that one has discarded
   * bitmaps to decode again. A visible exit side and a fresh mount skip the
   * wait, which is what makes pair-gating push and replace free.
   */
  needsDecodeWait: () => boolean;
  /**
   * Record that releaseAnimHold already wrote the released value to the DOM.
   *
   * From that moment the screen IS released, whatever the binding's state still
   * says, so a render in between must not write the paused value back over a
   * running animation. That is what lets the reconcile leave the release frame
   * (profile.deferReleaseCommit).
   */
  markReleased: (key: string) => void;
}

/** The state a hold starts in. At rest there is nothing to release. */
export function startAnimRelease(holdKey: string | null): AnimRelease {
  return { key: holdKey, released: holdKey === null };
}

/**
 * The state once the hold named `key` has been released. A release that arrives
 * after the next hold began changes nothing.
 */
export function completeAnimRelease(current: AnimRelease, key: string): AnimRelease {
  return current.key === key && !current.released ? { key, released: true } : current;
}

// One screen's hold, from render to render. The values only a render can see
// (was the screen frozen, has it ever rested) are kept here between renders.
export default function createScreenHold({
  holdKey: firstHoldKey,
  isFrozen: firstFrozen
}: Pick<ScreenHoldInput, "holdKey" | "isFrozen">): ScreenHold {
  let wasFrozen = firstFrozen;
  // A screen that mounts already holding never sees its hold key change, so the
  // first render's own freeze stands in for the previous one.
  let decodeWait = firstHoldKey !== null && firstFrozen;
  let releasedKey: string | null = null;
  let parkHeadKey: string | null = null;
  // Asked of rest rather than of the hold key: two pushes in a row SHARE a key
  // (`${status}:${transition}`), so comparing keys would call the second one a
  // mount too.
  let hasRested = false;

  return {
    render: ({ holdKey, release, isFrozen, isActive, status, partnerSurface }) => {
      if (holdKey === null) hasRested = true;

      const restarted = release.key !== holdKey;
      if (restarted) {
        // The previous hold's release must not leak into this one, and neither
        // must its park: the next hold can have the same key, and would park a
        // head whose cover was never measured.
        releasedKey = null;
        parkHeadKey = null;
        // Before wasFrozen moves on to this render's value.
        decodeWait = holdKey !== null && wasFrozen;
      }
      wasFrozen = isFrozen;

      const held = holdKey !== null && !restarted && !release.released && releasedKey !== holdKey;
      const attribute = resolveAnimHold({
        held,
        isActive,
        status,
        partnerOpaque: partnerSurface?.opaqueBackground === true
      });

      // Kept past the release on purpose: the attribute has to be there for the
      // whole head, and by then the hold itself has long read RELEASED.
      if (parkSurvivesRelease(attribute)) parkHeadKey = holdKey;

      return {
        release: restarted ? startAnimRelease(holdKey) : release,
        held,
        attribute,
        parkHead: holdKey !== null && parkHeadKey === holdKey,
        mounting: !hasRested
      };
    },
    needsDecodeWait: () => decodeWait,
    markReleased: (key) => {
      releasedKey = key;
    }
  };
}
