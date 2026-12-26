export interface LayerHostInput<Host> {
  /** The host an enclosing screen shares, or null when there is none. */
  inherited: Host | null;
  /** The host this screen rendered, or null until it has mounted one. */
  own: Host | null;
}

export interface LayerHostResolution<Host> {
  host: Host | null;
  rendersHost: boolean;
}

/**
 * Which element a screen's overlays go to. Only the outermost screen renders a
 * host: an overlay has to clear the bars of every screen above its own, and
 * those are drawn outside a nested screen's container.
 */
export default function resolveLayerHost<Host>({
  inherited,
  own
}: LayerHostInput<Host>): LayerHostResolution<Host> {
  return { host: inherited ?? own, rendersHost: !inherited };
}
