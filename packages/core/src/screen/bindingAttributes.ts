// THE BINDING'S HALF OF THE DOM PROTOCOL.
//
// @dom/attributes names the attributes. This module says which of them each
// element a binding renders carries, and how a value is written. The compiled
// rules, the engine and devtools match on the whole set, so an element that
// misses one attribute, or writes a boolean another way, stops animating with
// no error. A binding spreads these onto its elements instead of listing them.
//
// `undefined` means the attribute is left off, which every framework's spread
// does with it.

import type { NavigateStatus } from "@navigate/store";

import {
  ACTIVE_ATTR,
  ANIM_HOLD_ATTR,
  BAR_ACTIVE_ATTR,
  BAR_ATTR,
  BAR_ID_ATTR,
  BAR_ID_TYPE_ATTR,
  BAR_RIDING_ATTR,
  BAR_SPACER_ATTR,
  BAR_STATUS_ATTR,
  BAR_TRANSITION_ATTR,
  DECORATOR_ATTR,
  DECORATOR_NAME_ATTR,
  DECORATOR_OWNER_ATTR,
  LAYER_HOST_ATTR,
  LAYER_OWNER_ATTR,
  LAYER_SLOT_ATTR,
  MORPH_ATTR,
  MORPH_NAME_ATTR,
  PARK_HEAD_ATTR,
  PART_NAME_ATTR,
  ROUTER_ATTR,
  SCREEN_ATTR,
  STATUS_ATTR,
  TRANSITION_ATTR,
  type AnimHoldValue
} from "@dom/attributes";

import type { SharedBarId } from "@screen/store";

export type BindingAttributes = Record<string, string | undefined>;

/** The two shared bars: `app` at the top of the screen, `nav` at the bottom. */
export type SharedBarSlot = "app" | "nav";

export interface TransitionAttributesInput {
  transitionName: string;
  status: NavigateStatus;
  isActive: boolean;
}

export interface HeldTransitionAttributesInput extends TransitionAttributesInput {
  animHold: AnimHoldValue;
}

export interface ScreenAttributesInput extends HeldTransitionAttributesInput {
  id: string;
  /** Absent until hydration is over: a per-mount id can differ from the server's. */
  routerId: string | undefined;
  parkHead: boolean;
}

export interface SharedBarAttributesInput extends HeldTransitionAttributesInput {
  slot: SharedBarSlot;
  id: SharedBarId | undefined;
  routerId: string | undefined;
  riding: boolean;
}

export interface PartAttributesInput extends TransitionAttributesInput {
  name: string;
  routerId: string | undefined;
}

export interface DecoratorAttributesInput extends TransitionAttributesInput {
  name: string;
  ownerId: string;
  routerId: string | undefined;
}

export interface LayerSlotAttributesInput extends HeldTransitionAttributesInput {
  ownerId: string;
  routerId: string | undefined;
  ownerRendersHost: boolean;
}

export interface MorphAttributesInput {
  name: string | undefined;
  /** See resolveElementOwner. */
  insideScreen: boolean;
  transitionName: string;
  routerId: string | undefined;
}

export interface MorphOwnershipInput {
  /** See resolveElementOwner. */
  insideScreen: boolean;
  status: NavigateStatus;
  isActive: boolean;
}

export interface MorphOwnership {
  status: NavigateStatus;
  active: boolean;
}

const booleanAttributeValue = (value: boolean) => (value ? "true" : "false");

const transitionAttributes = (input: TransitionAttributesInput): BindingAttributes => ({
  [TRANSITION_ATTR]: input.transitionName,
  [STATUS_ATTR]: input.status,
  [ACTIVE_ATTR]: booleanAttributeValue(input.isActive)
});

const heldTransitionAttributes = (input: HeldTransitionAttributesInput): BindingAttributes => ({
  ...transitionAttributes(input),
  [ANIM_HOLD_ATTR]: input.animHold
});

export const screenAttributes = (input: ScreenAttributesInput): BindingAttributes => ({
  ...heldTransitionAttributes(input),
  [SCREEN_ATTR]: input.id,
  [ROUTER_ATTR]: input.routerId,
  // The compiled rule selects on presence, so "off" must be no attribute at all.
  [PARK_HEAD_ATTR]: input.parkHead ? "true" : undefined
});

export const sharedBarAttributes = (input: SharedBarAttributesInput): BindingAttributes => ({
  [BAR_ATTR]: input.slot,
  [BAR_ID_ATTR]: input.id === undefined ? undefined : String(input.id),
  [BAR_ID_TYPE_ATTR]: input.id === undefined ? undefined : typeof input.id,
  [ROUTER_ATTR]: input.routerId,
  [BAR_TRANSITION_ATTR]: input.transitionName,
  [BAR_STATUS_ATTR]: input.status,
  [BAR_ACTIVE_ATTR]: booleanAttributeValue(input.isActive),
  [BAR_RIDING_ATTR]: booleanAttributeValue(input.riding),
  [ANIM_HOLD_ATTR]: input.animHold
});

export const sharedBarSpacerAttributes = (slot: SharedBarSlot): BindingAttributes => ({
  [BAR_SPACER_ATTR]: slot
});

/**
 * The transition is the ENCLOSING screen's, so the compiled rule can hand the
 * part the clock that transition runs at (see resolvePartTiming), and so a part
 * in a nested Router's header follows the outer transition.
 */
export const partAttributes = (input: PartAttributesInput): BindingAttributes => ({
  ...transitionAttributes(input),
  [PART_NAME_ATTR]: input.name,
  [ROUTER_ATTR]: input.routerId
});

/**
 * `transitionName` must be the RESOLVED transition's name, the key the compiler
 * used. A decorator's rules belong to the pair, since its clock is that
 * transition's: the same decorator named by a second transition of another
 * length has a second rule set, which this element must not match.
 */
export const decoratorAttributes = (input: DecoratorAttributesInput): BindingAttributes => ({
  ...transitionAttributes(input),
  [DECORATOR_ATTR]: "true",
  [DECORATOR_NAME_ATTR]: input.name,
  [DECORATOR_OWNER_ATTR]: input.ownerId,
  [ROUTER_ATTR]: input.routerId
});

/** The host rides the screen that renders it, so its overlays leave with that screen. */
export const layerHostAttributes = (input: HeldTransitionAttributesInput): BindingAttributes => ({
  ...heldTransitionAttributes(input),
  [LAYER_HOST_ATTR]: ""
});

/**
 * A slot rides its owner only when another screen renders the host. The owner's
 * own host already rides this transition, and two composed transforms would
 * send the overlay twice as far as its screen.
 */
export const layerSlotAttributes = (input: LayerSlotAttributesInput): BindingAttributes => ({
  ...(input.ownerRendersHost ? {} : heldTransitionAttributes(input)),
  [LAYER_SLOT_ATTR]: "",
  [LAYER_OWNER_ATTR]: input.ownerId,
  [ROUTER_ATTR]: input.routerId
});

/**
 * A morph names its transition instead of leaving the runtime to find the nearest
 * screen above it. That walk is wrong for SHARED CHROME: a bar is rendered as a
 * sibling of the screen it belongs to, so the walk left the screen (root Router)
 * or landed on an enclosing Router's (nested). Both ends of a bar-to-bar pair
 * then resolved to the same still screen, and the pair never moved.
 *
 * A morph outside every screen, such as a mini player beside the stack, names
 * none. It has no side of a transition to be on, and the runtime pairs it by that
 * absence; on a pop, a status here would claim it is arriving.
 */
export const morphAttributes = ({
  name,
  insideScreen,
  transitionName,
  routerId
}: MorphAttributesInput): BindingAttributes => ({
  [MORPH_ATTR]: "",
  [MORPH_NAME_ATTR]: name,
  [TRANSITION_ATTR]: insideScreen ? transitionName : undefined,
  [ROUTER_ATTR]: insideScreen ? routerId : undefined
});

/** What attachMorph is told of a morph's screen, null outside every screen for the same reason. */
export const morphOwnership = ({
  insideScreen,
  status,
  isActive
}: MorphOwnershipInput): MorphOwnership | null =>
  insideScreen ? { status, active: isActive } : null;
