import { isKeyboardVisible } from "@screen/observeViewportScrollHeight";

import type { ScreenViewport } from "@screen/screenViewport";

// The surface a screen has when the app names none. Opaque, because only an
// opaque screen lets the one it covers stop painting during a transition.
const DEFAULT_BACKGROUND_COLOR = "white";

export interface ScreenLayoutInput {
  viewport: ScreenViewport;
  /** See observeViewportScrollHeight. */
  viewportScrollHeight: number;
  backgroundColor?: string;
  contentScrollable?: boolean;
  statusBarHeight?: string;
  hideStatusBar?: boolean;
  systemNavigationBarHeight?: string;
  hideSystemNavigationBar?: boolean;
}

export interface ScreenLayout {
  /** For the screen container and everything drawn against its edges. */
  position: "absolute" | "fixed";
  backgroundColor: string;
  screenOverflowY: "auto" | undefined;
  contentOverflowY: "auto" | undefined;
  /** The height to reserve for the status bar, or undefined to reserve none. */
  reservedStatusBarHeight: string | undefined;
  /** The height to reserve for the system navigation bar, or undefined to reserve none. */
  reservedSystemNavigationBarHeight: string | undefined;
  /**
   * For the shared bottom bar, its spacer and the system navigation bar's area.
   * An open keyboard covers that edge, and a bar left there would stand on it.
   */
  bottomDisplay: "none" | undefined;
  sharedTopBarTop: string | 0 | undefined;
  /**
   * Always set. The bar is drawn after the screen's own box, so one with no
   * offset would stay where the document puts it, which is the top.
   */
  sharedBottomBarBottom: string | 0;
}

export default function resolveScreenLayout({
  viewport,
  viewportScrollHeight,
  backgroundColor = DEFAULT_BACKGROUND_COLOR,
  contentScrollable = true,
  statusBarHeight,
  hideStatusBar,
  systemNavigationBarHeight,
  hideSystemNavigationBar
}: ScreenLayoutInput): ScreenLayout {
  const reservedSystemNavigationBarHeight =
    (!hideSystemNavigationBar && systemNavigationBarHeight) || undefined;

  return {
    position: viewport.contained ? "absolute" : "fixed",
    backgroundColor,
    screenOverflowY: contentScrollable ? undefined : "auto",
    contentOverflowY: contentScrollable ? "auto" : undefined,
    reservedStatusBarHeight: (!hideStatusBar && statusBarHeight) || undefined,
    reservedSystemNavigationBarHeight,
    bottomDisplay: isKeyboardVisible(viewportScrollHeight) ? "none" : undefined,
    sharedTopBarTop: hideStatusBar ? 0 : statusBarHeight,
    sharedBottomBarBottom: reservedSystemNavigationBarHeight ?? 0
  };
}
