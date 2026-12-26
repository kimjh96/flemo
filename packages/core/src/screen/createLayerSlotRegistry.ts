export interface LayerSlotRegistry {
  /**
   * Take a slot that mounted, and return what to call when that slot leaves. A
   * screen can hold several overlays, so one leaving must not take the others
   * with it.
   */
  register: (element: HTMLElement) => () => void;
}

/**
 * Tracks whether a screen has an overlay in the layer host. Its decorator is
 * drawn there only while it does, because one drawn there without an overlay
 * would cover the shared bars on every transition.
 */
export default function createLayerSlotRegistry(
  onChange: (hasLayerSlot: boolean) => void
): LayerSlotRegistry {
  const slots = new Set<HTMLElement>();
  return {
    register: (element) => {
      slots.add(element);
      onChange(true);
      return () => {
        slots.delete(element);
        onChange(slots.size > 0);
      };
    }
  };
}
