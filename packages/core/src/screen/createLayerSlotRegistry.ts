import captureSettle from "@transition/captureSettle";

import { captureAnimationClocks } from "@dom/staging";

export interface LayerSlotRegistry {
  /**
   * Take a slot that mounted, and return what to call when that slot leaves. A
   * screen can hold several overlays, so one leaving must not take the others
   * with it.
   */
  register: (element: HTMLElement) => () => void;
  /** Take the decorator that mounted, or null when it leaves. */
  attachDecorator: (element: HTMLElement | null) => void;
}

/**
 * Tracks whether a screen has an overlay in the layer host. Its decorator is
 * drawn there only while it does, because one drawn there without an overlay
 * would cover the shared bars on every transition.
 *
 * So the first overlay to open and the last to close replace the decorator with
 * another element in the other place, and a CSS animation starts over on a new
 * element: a dim at full strength would drop to clear and fade in again. What a
 * released swipe left running does not follow to the new element at all, so a
 * dim on its way out would jump back to full. The element that arrives takes
 * over the motion of the one it replaces, whichever it is. `decorator`
 * is where the binding keeps that element for the rest of the engine, and
 * `onDecoratorMount` runs once it is there.
 */
export default function createLayerSlotRegistry(
  onChange: (hasLayerSlot: boolean) => void,
  decorator: { current: HTMLElement | null },
  onDecoratorMount: () => void
): LayerSlotRegistry {
  const slots = new Set<HTMLElement>();
  let continueMotion: ((arrived: HTMLElement) => void) | null = null;

  const update = (change: () => void) => {
    const hadLayerSlot = slots.size > 0;
    change();
    const hasLayerSlot = slots.size > 0;
    if (hasLayerSlot !== hadLayerSlot && decorator.current) {
      const clocks = captureAnimationClocks(decorator.current, { includeRoot: true });
      const continueSettle = captureSettle(decorator.current);
      continueMotion = (arrived) => {
        clocks.restore(arrived);
        continueSettle(arrived);
      };
      // The binding replaces the decorator in this same task. A clock kept any
      // longer would be behind the transition, or belong to an earlier one.
      queueMicrotask(() => {
        continueMotion = null;
      });
    }
    onChange(hasLayerSlot);
  };

  return {
    register: (element) => {
      update(() => slots.add(element));
      return () => update(() => slots.delete(element));
    },
    attachDecorator: (element) => {
      decorator.current = element;
      if (!element) return;
      continueMotion?.(element);
      continueMotion = null;
      onDecoratorMount();
    }
  };
}
