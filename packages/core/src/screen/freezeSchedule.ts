import { isDesktopBlink } from "@platform/engineProbes";

import type { ScreenFreezeMode } from "./computeScreenFreeze";

// How long past the convergence the covered screen keeps its live (but
// invisible) state before the freeze commit lands. Comfortably past the
// settle window the eye still watches (drops measured at 400-700ms into
// 600ms transitions) while short enough that a covered screen never accumulates
// meaningful background work.
const FREEZE_DEFER_MS = 600;

// How long a covered screen stays LIVE at rest before the hide actually
// applies (steady-60 desktops). The hide/unhide pair is the expensive part of
// Activity for a large screen (an infinite-scroll list): hiding tears down its
// layers and raster, unhiding re-styles, re-lays-out and re-rasters the whole
// subtree. Glass-measured (2026-08-18): at the natural browse rhythm — detail
// for a second, then back — the push's hide landed ~170ms before the pop's
// unhide, and that overlapping thrash froze 8-12 consecutive pop frames.
// Debouncing the hide means a quick round-trip never freezes at all (the pop
// cancels the pending hide), while a genuine stay still freezes and reclaims
// memory once the user has settled.
const FREEZE_REST_DEBOUNCE_MS = 3000;

/**
 * How long, in milliseconds, a freezing screen stays live at rest before the
 * hide applies. 0 hides it at once.
 *
 * Immediate everywhere except a DESKTOP BLINK screen that a pop could come back
 * to, where the hide debounces past the browse-rhythm window (see
 * FREEZE_REST_DEBOUNCE_MS).
 *
 * A deep screen is not that screen. computeScreenFreezeMode makes the same
 * distinction and says why: a rapid push storm never offers a quiet window, so
 * deferring the deep freezes let 15-20 live full-screen layers accumulate. When
 * this wait ignored the mode, every screen in a stack kept painting for three
 * seconds after it was covered, so anything that made the screens above it
 * translucent showed the whole pile.
 *
 * The debounce trades MEMORY (one screen kept alive a few seconds longer) for
 * the hide/unhide raster thrash a quick detail-and-back otherwise pays, an
 * argument about what the machine can spare, not about its refresh rate. It
 * keyed on the steady-60 verdict until 2026-08-21 only because that verdict
 * once routed the driver and every desktop default hung off it; a desktop pays
 * the same raster either way, and no longer waits two transitions to stop
 * paying it.
 */
const resolveFreezeRestDelay = (mode: ScreenFreezeMode): number =>
  mode === "immediate" || !isDesktopBlink() ? 0 : FREEZE_REST_DEBOUNCE_MS;

/**
 * Whether a screen is frozen in the commit that renders `mode`. Leave `frozen`
 * out on the first render: a screen that mounts already covered starts frozen.
 *
 * A participant wakes in this very commit, and a DEEP screen freezes in it: its
 * cover has been up for a full transition already. Only the JUST-COVERED screen
 * keeps what it had, and `scheduleFreeze` decides when it changes.
 */
export const settleFrozen = (mode: ScreenFreezeMode, frozen = true): boolean =>
  mode === "deferred" ? frozen : mode === "immediate";

/**
 * Freezes the just-covered screen once its cover has settled. Returns the cancel,
 * which the binding calls whenever `mode` or `frozen` changes and on unmount.
 *
 * The deferral exists because the freeze is a large commit: it disconnects the
 * covered screen's whole effect tree, and applying it at the COMPLETED flip
 * stacks that commit onto the exact frames the eye watches settle (measured
 * on-device, paired A/B over 117 transitions: ~0.2 dropped frames per transition
 * from this commit alone). The cancel re-arms it whenever a new transition
 * starts, so it only ever lands in a quiet window. That is why it must NOT govern
 * deep screens: a rapid push storm never offers one, and deferring the deep
 * freezes let 15-20 live full-screen layers accumulate (whole-app flicker at
 * depth).
 */
export const scheduleFreeze = (
  mode: ScreenFreezeMode,
  frozen: boolean,
  freeze: () => void
): (() => void) | undefined => {
  if (mode !== "deferred" || frozen) return undefined;
  const timer = setTimeout(freeze, FREEZE_DEFER_MS);
  return () => clearTimeout(timer);
};

/**
 * Whether a screen is hidden (its effects unmounted, its boxes dropped) in the
 * commit that renders `freeze`. Leave `hidden` out on the first render.
 *
 * Waking is instant: the returning screen must be visible in the same paint as
 * its status flip.
 */
export const settleHidden = (freeze: boolean, hidden = true): boolean => freeze && hidden;

export interface ScheduleHideInput {
  freeze: boolean;
  hidden: boolean;
  /** Defaults to "deferred", the mode of the screen a pop could come back to. */
  mode?: ScreenFreezeMode;
}

/**
 * Hides a frozen screen when its rest delay is over, at once when there is
 * none. Returns the cancel, which the binding calls whenever an input changes and
 * on unmount, so a quick pop never pays for the hide.
 */
export const scheduleHide = (
  { freeze, hidden, mode = "deferred" }: ScheduleHideInput,
  hide: () => void
): (() => void) | undefined => {
  if (!freeze || hidden) return undefined;
  const delay = resolveFreezeRestDelay(mode);
  if (delay === 0) {
    hide();
    return undefined;
  }
  const timer = setTimeout(hide, delay);
  return () => clearTimeout(timer);
};
