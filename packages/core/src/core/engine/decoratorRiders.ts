import type { Transition, TransitionVariant } from "@transition/typing";
import { resolveVariantMotion } from "@transition/variantMotion";

import {
  attrSelector,
  attrValueSelector,
  DECORATOR_ATTR,
  DECORATOR_OWNER_ATTR,
  ROUTER_ATTR,
  SCREEN_ATTR
} from "@dom/attributes";
import { resolveDecoratorTiming } from "@transition/decorator/resolveDecoratorTiming";

import type { RiderMotion } from "@core/engine/riderSwipe";
import type { Decorator } from "@transition/decorator/typing";

/**
 * Every copy of one screen's decorator.
 *
 * A screen with a `<Layer>` slot renders its dim twice, and the second copy
 * is portalled OUT of the container so it can cover what the overlay carried
 * out with it — which also puts it above the original in paint order. An
 * own-child query finds the one underneath; the eye is on the other. Device-
 * read on a consumer's swipe back: the ridden dim tracked the finger
 * perfectly at 0.90 → 0.64 while the copy on top of it held still, so every
 * number said healthy and the glass showed nothing.
 *
 * The screen id alone does not name an owner: it is unique only within its
 * Router, and every Router's first screen is "root".
 */
export const decoratorsOf = (screen: HTMLElement | null): HTMLElement[] => {
  const owner = screen?.getAttribute(SCREEN_ATTR);
  if (!screen || !owner) return [];
  const router = screen.getAttribute(ROUTER_ATTR);
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      attrSelector(DECORATOR_ATTR) + attrValueSelector(DECORATOR_OWNER_ATTR, owner)
    )
  ).filter((decorator) => decorator.getAttribute(ROUTER_ATTR) === router);
};

interface DecoratorSide {
  element: HTMLElement | null;
  /** Whether this is the dragged screen's decorator, not the one underneath. */
  active: boolean;
  phase: RiderMotion["phase"];
}

/**
 * The decorators a drag moves itself, on the same terms as parts and on their
 * own clock.
 *
 * Apart from the parts because they are ready the moment the gesture is: unlike
 * a bar part, a dim is where the binding rendered it and the drag never moves
 * it. An author who wrote a swipe hook owns the decorator, so it gets no rider.
 */
export const decoratorRiders = (
  transition: Transition,
  decorator: Decorator | undefined,
  sides: readonly DecoratorSide[]
): RiderMotion[] => {
  if (!decorator || decorator.onSwipe || decorator.onSwipeStart) return [];
  const clock = resolveDecoratorTiming(transition, decorator);
  return sides.flatMap(({ element, active, phase }) => {
    const motion = resolveVariantMotion(clock, `POPPING-${active}` as TransitionVariant);
    // THE SAME PHASE AS A PART, AND FOR THE SAME REASON, even though a
    // decorator does not take the screen's CURVE the way a part does.
    //
    // Those are two questions and the first draft of this answered only one
    // of them. Whose curve the dim RUNS is settled by what it animates: a
    // luminance ramp on a positional decelerate curve is an abrupt step with
    // a long invisible tail, so `overlay` leaves its easing unwritten and
    // `resolveDecoratorTiming` never inherits one. Where the dim SITS while a
    // finger is down is a different question, and reading the gesture through
    // the screen's curve does not change the dim's own.
    //
    // Left position-controlled it was the worst offender on the bench:
    // measured on a cupertino pop at a screen three quarters across, the
    // transition has this dim at 0.62 and the drag had it at 0.245. It also
    // contradicted the decorator's own design, which spreads the dim evenly
    // over the DURATION it inherits; a drag linear in screen position is
    // anything but even in time under a front-loaded curve.
    return element && motion ? [{ element, motion, phase }] : [];
  });
};
