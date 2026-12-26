import { sharedBarsMatch } from "@screen/computeBarRiding";

import type { ScreenStoreApi, SharedBarMetadata, SharedBarsMetadata } from "@screen/store";

// The height a screen reserves for a shared bar.
//
// A bar renders outside the screen that scrolls under it, so the screen keeps a
// spacer of the same height. Everything here keeps the two from ever painting
// at different sizes. A bar is described by its metadata; `undefined` means the
// screen has none.

/** A height, and the bar it was measured from. */
export interface SharedBarMeasurement {
  key: string | null;
  height: number;
}

export interface CommitSharedBarHeightInput {
  store: ScreenStoreApi;
  screenId: string;
  position: keyof SharedBarsMetadata;
  /** The measured bar (see sharedBarKey). */
  key: string | null;
  height: number;
  spacer: HTMLElement | null;
  /** Keep the measurement for the binding's next render and registration. */
  record: (measurement: SharedBarMeasurement) => void;
}

/**
 * What tells one bar's measurement from another's. The type is part of it
 * because the ids `1` and `"1"` name two different bars.
 */
export function sharedBarKey(bar: SharedBarMetadata | undefined): string | null {
  return bar ? `${typeof bar.id}:${String(bar.id)}` : null;
}

/**
 * The height to reserve in this render. A matching partner's last measurement
 * stands in until this screen's own bar has laid out, so the FIRST render
 * already reserves the right space.
 */
export function reservedBarHeight(
  bar: SharedBarMetadata | undefined,
  measurement: SharedBarMeasurement,
  partner: SharedBarMetadata | undefined
): number {
  const measured = measurement.key === sharedBarKey(bar) ? measurement.height : 0;
  if (measured) return measured;
  return sharedBarsMatch(bar, partner) ? (partner?.height ?? 0) : 0;
}

/** What to register for a bar: its identity, with a height only if it is this bar's own. */
export function measuredBarMetadata(
  bar: SharedBarMetadata | undefined,
  measurement: SharedBarMeasurement
): SharedBarMetadata | undefined {
  if (!bar) return undefined;
  return {
    id: bar.id,
    height: measurement.key === sharedBarKey(bar) ? measurement.height : undefined
  };
}

/** The measurement to keep: the current object when nothing changed, so no render follows. */
export function nextBarMeasurement(
  current: SharedBarMeasurement,
  next: SharedBarMeasurement
): SharedBarMeasurement {
  return current.key === next.key && current.height === next.height ? current : next;
}

/**
 * The spacer, the binding's measurement and the store are written together, so
 * no reader can see a height the other two do not have yet.
 */
export function commitSharedBarHeight({
  store,
  screenId,
  position,
  key,
  height,
  spacer,
  record
}: CommitSharedBarHeightInput): void {
  // A frozen screen measures 0; its bar has not shrunk (see observeBarHeight).
  if (height <= 0 || key === null) return;
  // A measurement can arrive before the binding renders again. Writing the
  // spacer here keeps a paint from showing a real bar over a zero-height
  // reservation.
  if (spacer) spacer.style.minHeight = `${height}px`;
  record({ key, height });
  store.getState().updateSharedBarHeight(screenId, position, height);
}
