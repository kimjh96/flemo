import type { NavigateStatus } from "@navigate/store";

/**
 * The status a binding subscribes to for one screen, or for an element in it.
 *
 * A screen resting below the running pair cannot be seen, yet a live
 * subscription re-rendered it and rewrote its attributes on every navigation:
 * measured as a storm of attribute writes that grows with the stack's depth, and
 * one that restarted the compiled keyframes of covered decorators. A constant
 * answer keeps the subscription quiet. A screen that takes part again learns it
 * from the history, which re-renders it and asks here once more.
 */
export default function pinRestingStatus(status: NavigateStatus, resting: boolean): NavigateStatus {
  return resting ? "COMPLETED" : status;
}
