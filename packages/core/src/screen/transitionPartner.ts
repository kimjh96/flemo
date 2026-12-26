import type { History } from "@history/store";

export interface TransitionParticipantInput {
  isActive: boolean;
  zIndex: number;
  index: number;
}

export interface TransitionPartnerInput {
  isActive: boolean;
  index: number;
  histories: readonly Pick<History, "id">[];
}

// Only the top screen and the one beneath it ever take part in a transition.
// A binding also uses this to pin a deeper screen's status subscription to a
// constant, so the store's transitional flips never re-render it: measured at
// depth ~20, the un-pinned subscription turned every navigation's status flip
// into an O(depth) re-render plus an attribute-write storm landing exactly on
// the convergence frames.
export function participatesInTransition(input: TransitionParticipantInput): boolean {
  return input.isActive || input.zIndex === input.index - 1;
}

// The screen on the other side of this one's transition: the active top looks
// one below, a prev looks at the top. It is who the shared bars are handed to,
// and whose surface decides whether this screen can park behind a cover.
export function findTransitionPartnerId(input: TransitionPartnerInput): string | undefined {
  return input.histories[input.isActive ? input.index - 1 : input.index]?.id;
}
