import { layerDimLevel } from "@dom/stacking";

export interface DecoratorPlacementInput {
  /** Whether the screen has an overlay in the layer host. */
  hasLayerSlot: boolean;
  /** Null until the outermost screen has mounted its host. */
  layerHost: HTMLElement | null;
  stackPosition: number;
}

export type DecoratorPlacement =
  { place: "screen" } | { place: "layer"; host: HTMLElement; level: number } | { place: "nowhere" };

/**
 * Where a screen's decorator is drawn. It follows the screen's overlays out,
 * because one left in the container cannot cover them. It is never drawn in both
 * places: the host is above the container too, so two dims of 10% would darken
 * the screen by 19%. That is also why a missing host does not fall back to the
 * container.
 */
export default function resolveDecoratorPlacement({
  hasLayerSlot,
  layerHost,
  stackPosition
}: DecoratorPlacementInput): DecoratorPlacement {
  if (!hasLayerSlot) return { place: "screen" };
  if (!layerHost) return { place: "nowhere" };
  return { place: "layer", host: layerHost, level: layerDimLevel(stackPosition) };
}
