export interface LayerSlotRegistry {
  /**
   * Take a slot that mounted, or null for one that left, and answer whether the
   * screen still has an overlay in the layer host.
   */
  register: (element: HTMLElement | null) => boolean;
}

/**
 * Tracks whether a screen has an overlay in the layer host. Its decorator is
 * drawn there only while it does, because one drawn there without an overlay
 * would cover the shared bars on every transition.
 */
export default function createLayerSlotRegistry(): LayerSlotRegistry {
  const slots = new Set<HTMLElement>();
  return {
    register: (element) => {
      if (element) slots.add(element);
      else slots.clear();
      return slots.size > 0;
    }
  };
}
