import { useState, type RefObject } from "react";

import { createLayerSlotRegistry, followDrag, resolveDecoratorPlacement } from "@flemo/core";

import useStores from "@stores/useStores";

/**
 * Placement and slot registry share one hook because the first or last slot
 * moves the decorator to a new element, which has to pick up where the old one
 * was before the browser paints.
 */
export default function useDecoratorPlacement(
  decoratorRef: RefObject<HTMLElement | null>,
  layerHost: HTMLElement | null,
  stackPosition: number
) {
  const stores = useStores();
  // Whether this screen currently HAS an escaped overlay. The dim has to follow
  // one out, and a dim rendered unconditionally would paint over the shared bars
  // on every transition whether an overlay exists or not.
  const [hasLayerSlot, setHasLayerSlot] = useState(false);
  const [layerSlots] = useState(() =>
    createLayerSlotRegistry(setHasLayerSlot, decoratorRef, () => followDrag(stores.navigate))
  );
  const decoratorPlacement = resolveDecoratorPlacement({
    hasLayerSlot,
    layerHost,
    stackPosition
  });

  return { layerSlots, decoratorPlacement };
}
