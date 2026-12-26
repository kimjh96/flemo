/** What the screens of a stack are positioned against. */
export interface ScreenViewport {
  /**
   * True when a region box bounds the screens instead of the browser viewport.
   * Their containers and bars are then absolute rather than fixed.
   */
  contained: boolean;
}

// One object each, so a binding can hand them to its context without giving
// every screen a new value per render.
export const BROWSER_VIEWPORT: ScreenViewport = { contained: false };
export const CONTAINED_VIEWPORT: ScreenViewport = { contained: true };

/**
 * Whether a Router at this depth sits inside another one. Asked of the depth
 * and not of an enclosing store bundle, which a hosted root Router has too.
 */
export const isNestedRouter = (depth: number): boolean => depth > 0;

export const resolveRouterViewport = (nested: boolean): ScreenViewport =>
  nested ? CONTAINED_VIEWPORT : BROWSER_VIEWPORT;

/** The box that bounds contained screens and clips them as they slide. */
export const SCREEN_REGION_STYLE = { position: "relative", overflow: "hidden" } as const;

/**
 * A nested Router's region is also a stacking context. Its transition layers
 * have a z-index above every screen, which would otherwise compete with the page
 * around the region: a menu the app opened over it was painted under a moving
 * Morph.
 */
export const NESTED_ROUTER_REGION_STYLE = {
  ...SCREEN_REGION_STYLE,
  isolation: "isolate"
} as const;
