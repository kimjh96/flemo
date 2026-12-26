import type { NavigateStatus } from "@navigate/store";

// Whether a click on a moving screen must be swallowed. PUSHING / REPLACING used
// to apply pointer-events:none to the entire moving screen. That blocked
// activation, but also permanently targeted a transition-adjacent scroll at the
// covered screen. The destination stays hit-testable for native scrolling, and
// only the activation is refused.
export default function blocksActivation(status: NavigateStatus): boolean {
  return status === "PUSHING" || status === "REPLACING";
}
