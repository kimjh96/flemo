import { useState, type RefObject } from "react";

import { createLayerSlotRegistry, followDrag, resolveDecoratorPlacement } from "@flemo/core";

import useStores from "@stores/useStores";

/**
 * Where this screen's decorator is drawn, and the registry its element and the
 * screen's `<Layer>` slots report to.
 */
export default function useDecoratorPlacement(
  decoratorRef: RefObject<HTMLElement | null>,
  layerHost: HTMLElement | null,
  zIndex: number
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
    stackPosition: zIndex
  });

  return { layerSlots, decoratorPlacement };
}
