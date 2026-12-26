import { isDesktopBlink } from "@platform/engineProbes";

import type { ScreenFreezeMode } from "./computeScreenFreeze";

// How long past the convergence the covered screen keeps its live (but
// invisible) state before the freeze commit lands. Comfortably past the
// settle window the eye still watches (drops measured at 400-700ms into
// 600ms transitions) while short enough that a covered screen never accumulates
// meaningful background work.
export const FREEZE_DEFER_MS = 600;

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
export const resolveFreezeRestDelay = (mode: ScreenFreezeMode): number =>
  mode === "immediate" || !isDesktopBlink() ? 0 : FREEZE_REST_DEBOUNCE_MS;
