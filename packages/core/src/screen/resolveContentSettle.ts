import type { NavigateStatus } from "@navigate/store";

import { resolvePlatformProfile } from "@platform/profile";

import type { ContentSettleOptions } from "@screen/animStartAnchor";

export interface ResolveContentSettleInput {
  isActive: boolean;
  status: NavigateStatus;
  /** Whether this screen is mounting into the transition it is holding for. */
  mounting: boolean;
}

// ms. No qualifying mount commit within this means a warm or light screen:
// release with no felt delay.
const FIRST_COMMIT_WAIT_MS = 120;

// ms. The hard backstop (one transition span), so even a pathological render can
// never strand the motion. Render-settle waits the full quiet window (see
// quietSpan) so a straggler commit can't hit the release frame.
const SETTLE_CAP_MS = 700;

// ms. The grace exists to let a screen's MOUNT EFFECTS declare themselves: they
// issue their requests a tick after the paint this gate anchors to, so giving up
// before that would call a loading screen warm. A screen that is not mounting
// has no such tick coming: a pop moves two screens that both existed before it,
// and the storm the gate watches for there is the Activity unfreeze, which
// commits inside the paint anchor and is seen directly (the observer attaches at
// t=0). Waiting the grace out on top of that was 60ms of dead transition on
// every pop, measured on an empty two-screen stage as 117ms of hold where 67 is
// the anchor plus the raster guard. The guard is what keeps this honest: a
// give-up still has to ride two fast frames, so a screen whose block has not run
// yet keeps waiting.
//
// TAKING IT OFF THE PUSH TOO WAS TRIED AND FALSIFIED (glass, 2026-09-22). It is
// a real saving and it measures well: the playground's push held 117-134ms with
// the grace and 67-99ms without, so the motion starts some 50ms sooner. Those
// are also the 50ms the mount's effects need to declare themselves: the reviewer
// watched the transition come apart halfway through without them. A push MOUNTS,
// so the tick this waits for is real there; a pop does not, which is why the
// same removal was right on that side and wrong on this one.
const MOUNT_EFFECTS_GRACE_MS = 60;

// Added nodes. The ACTIVE side counts only a mount-sized commit.
const MOUNT_COMMIT_MIN_NODES = 30;

// Added nodes. The RETURNING side of a pop must wait out the PREVIOUS push's
// landing storm (the batched arrival reveal + query writes land two frames past
// that transition's rest, exactly when a natural browse rhythm pops back). Those
// reveal commits are node-light, so the mount-sized threshold ignored them and
// launched the pop INTO the storm: live-correlated (2026-08-18) with the
// cold-path-only, rhythm-dependent stutter (warm revisits, which have no landing
// storm, were judged smooth). Any commit re-arms the quiet window there.
const RETURNING_COMMIT_MIN_NODES = 1;

// The gate arms on the screen whose render storm threatens the transition: the
// ACTIVE side on push (fresh mount), and on pop BOTH sides, because the pop's
// storm belongs to the INACTIVE returning screen (its Activity unfreeze
// re-renders the whole stack entry: device-measured 46-commit pops with flip
// 288ms). Glass-proved 2026-08-18: with the atomic flip closing the release gap,
// an ungated returning screen lands its unfreeze storm MID-transition (133-233ms
// frozen blocks in the pop motion) where the state-routed release had been
// hiding it as a (felt-as-dead-tap) delayed start. The pair coordinator already
// barriers the pop pair, so gating the returning side moves the WHOLE pair's
// departure past the storm. REPLACE (tab fade) stays ungated: a whole-screen
// fade reads a wait as a dead tap.
const hasRenderStorm = (isActive: boolean, status: NavigateStatus): boolean =>
  status === "POPPING" || (isActive && status === "PUSHING");

// The RENDER-settle gate for one screen's hold, or undefined when it holds
// without one: keep the motion back until the ENTERING screen's mount render
// quiesces, so the opening plays in a quiet window instead of losing frames to
// the screen's own commit storm (device-measured detail-push jank,
// driver-independent). Unlike the #226 gate this does NOT wait on data
// (renderSettleOnly): a light screen sees no qualifying commit and releases at
// firstWaitMs; a heavy one waits out its render (adaptive) then starts clean.
//
// It was thought WebKit-only (Blink rides the compiled compositor through
// main-thread stalls), but device A/B on a demoted Note 9 falsified that: its
// heavy detail mount runs a ~290ms main-thread task that stalls even the
// compositor's initial commit/layerization, so gating the release to AFTER that
// task measurably helped (gate on = slight hitch, gate off = worse). Which
// populations arm is settleGateActive's answer alone. While the binding kept its
// own copy of that condition, the two drifted and Android ran ungated for two
// rounds.
export default function resolveContentSettle({
  isActive,
  status,
  mounting
}: ResolveContentSettleInput): ContentSettleOptions | undefined {
  if (!resolvePlatformProfile().renderSettleGate || !hasRenderStorm(isActive, status)) {
    return undefined;
  }
  return {
    firstWaitMs: FIRST_COMMIT_WAIT_MS,
    capMs: SETTLE_CAP_MS,
    graceMs: mounting ? MOUNT_EFFECTS_GRACE_MS : 0,
    minNodes: isActive ? MOUNT_COMMIT_MIN_NODES : RETURNING_COMMIT_MIN_NODES,
    renderSettleOnly: true
  };
}
