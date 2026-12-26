import type { NavigateStatus } from "@navigate/store";

import { ANIM_HOLD } from "@dom/attributes";

import { resolvePlatformProfile } from "@platform/profile";

export type AnimHoldValue = (typeof ANIM_HOLD)[keyof typeof ANIM_HOLD];

export interface ResolveAnimHoldInput {
  /** Whether the transition's animation is still held (see animHoldKey). */
  held: boolean;
  isActive: boolean;
  status: NavigateStatus;
  /** Whether the partner screen, which covers this one, has an opaque background. */
  partnerOpaque: boolean;
}

// Which form the hold takes. "park" pre-positions a COVERED entering screen
// (pop) at its destination so its tiles rasterize during the hold;
// "park-under" is the push-side mirror: the ACTIVE ENTERING screen (push/
// replace only: on pop the active screen is the LEAVING top, and sinking it
// would expose the returning screen, a back-navigation flash) parks at its
// destination but z-ordered BENEATH the previous screen, which covers it for
// the hold window. Both need the partner's surface to be verifiably opaque,
// otherwise the park would shine through. Everything else holds paused
// ("true"); variants without a matching park rule fall back to paused under
// any park value, so this can never flash.
export default function resolveAnimHold({
  held,
  isActive,
  status,
  partnerOpaque
}: ResolveAnimHoldInput): AnimHoldValue {
  if (!held) return ANIM_HOLD.RELEASED;
  if (!partnerOpaque) return ANIM_HOLD.HELD;
  if (!isActive) return ANIM_HOLD.PARK;
  if (status !== "PUSHING" && status !== "REPLACING") return ANIM_HOLD.HELD;
  // Touch WebKit parks the entering screen ON TOP at 0.02 opacity by default
  // (2026-08-20/21 device round): park-under leaves the layer occluded, and the
  // tiles the slide is about to reveal are then first rastered at the release,
  // the ~100ms the head exists to cover. Painting them during the hold
  // measurably steadied the motion (drops in the moving phase 2/19 → 1/19 on a
  // real iPhone). Read per decision, never hoisted: the profile is live.
  return resolvePlatformProfile().parkOver ? ANIM_HOLD.PARK_OVER : ANIM_HOLD.PARK_UNDER;
}

// Whether the head that follows this hold may keep the park pose instead of the
// authored from-pose (see PARK_HEAD_ATTR).
//
// THE TEST IS WHETHER THE CONCEALMENT SURVIVES THE RELEASE, and the three
// parks answer it differently:
//   - PARK_OVER hides the screen with its own near-zero opacity. An opacity is
//     part of the animation, so the head can keep applying it.
//   - PARK hides the covered screen under the one moving over it, which is
//     held on the SAME clock and so is still in its own head. Nothing has to
//     be re-applied for it to stay hidden.
//   - PARK_UNDER hides the entering screen under a z-index THE BINDING drops
//     the moment the hold releases. Carrying that pose past the release would
//     uncover the screen whole.
export function parkSurvivesRelease(hold: AnimHoldValue): boolean {
  return hold === ANIM_HOLD.PARK_OVER || hold === ANIM_HOLD.PARK;
}
