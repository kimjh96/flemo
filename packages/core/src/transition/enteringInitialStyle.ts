import type { NavigateStatus } from "@navigate/store";

import type { InitialTarget } from "@transition/cssTypes";

import { ANIM_HOLD, type AnimHoldValue } from "@dom/attributes";

export interface EnteringInitialStyleInput {
  initial: InitialTarget;
  isActive: boolean;
  status: NavigateStatus;
  /** The screen's hold, when it has one (see resolveAnimHold). */
  hold?: AnimHoldValue;
}

// The inline style holding an actively entering screen at its transition's
// `initial` value for the very first styled frame, before the compiled
// animation applies. Only the actively entering screen needs it; everything
// else either has a CSS rest rule applying (IDLE/COMPLETED) or is in the
// middle of an animation whose keyframe `from` block already enforces the
// entry value. Framework-neutral: bindings spread the result into the scope's
// inline style.
export default function enteringInitialStyle(input: EnteringInitialStyleInput): {
  transform?: string;
  opacity?: string;
} {
  const { initial, isActive, status, hold } = input;
  // The compiled park rule holds this screen at its DESTINATION; an inline
  // `from` would override that rule and defeat the park. On release the
  // attribute drops, this style returns in the same commit, and the animation
  // plays from its own `from` keyframe over the already rasterized layer.
  if (hold === ANIM_HOLD.PARK_UNDER || hold === ANIM_HOLD.PARK_OVER) return {};
  if (!isActive) return {};
  if (status !== "PUSHING" && status !== "REPLACING") return {};
  const initialDecls: { transform?: string; opacity?: string } = {};
  // 3D forms to match the compiled keyframes (see transformPart in
  // compileTransitionStyles): a 2D-transformed layer pixel-snaps under
  // Chromium, and the initial frame must sit on the same compositing path the
  // animation will run on.
  if (typeof initial.x === "number") initialDecls.transform = `translate3d(${initial.x}px, 0, 0)`;
  if (typeof initial.x === "string") initialDecls.transform = `translate3d(${initial.x}, 0, 0)`;
  if (typeof initial.y === "number") initialDecls.transform = `translate3d(0, ${initial.y}px, 0)`;
  if (typeof initial.y === "string") initialDecls.transform = `translate3d(0, ${initial.y}, 0)`;
  if (typeof initial.opacity === "number") initialDecls.opacity = `${initial.opacity}`;
  return initialDecls;
}
