import { clearInlineAnimation, trackInlineWrite } from "@transition/animateInline";
import { matchesTransitionAnimationName } from "@transition/compileTransitionStyles";
import type { VariantMotion } from "@transition/variantMotion";

// CANCEL-RESUME: putting a browser-cancelled compiled animation back on its
// own timeline.
//
// WebKit cancels a running CSS animation whenever a commit invalidates the
// element's style in a way that drops the animation — a suspended mount
// resolving mid-transition is the common one. Left alone the participant simply
// stops where it was and the transition dies silently under the incoming screen.
//
// The fix is to restart it with a NEGATIVE inline `animation-delay` equal to
// the elapsed time, so the replay rejoins the original clock instead of
// starting over. A budget bounds the churn: an element whose commits keep
// re-invalidating it concedes rather than looping.

// Cancel-resume budget: how many browser-cancels of one element's compiled
// animation the engine will resume before conceding (the active scope then
// resolves its task; a pure-resume participant simply stops). Bounds the churn
// of a suspended-mount commit re-invalidating the layer repeatedly.
export const RESUME_BUDGET = 4;

// Whole-millisecond CSS time string. Guards against float noise in the inline
// `animation-delay` (e.g. -0.075 instead of -0.07500000000000001).
const cssSeconds = (seconds: number) => `${Math.round(seconds * 1000) / 1000}s`;

// Cancels the engine ITSELF caused and has already compensated for.
//
// Taking an element out of the document cancels every CSS animation on it, so
// staging a shared bar's part into the part layer (barPartStaging.ts) fires
// `animationcancel` exactly like a browser-dropped animation does — and the
// recovery below then "rejoins the original clock" by writing a negative inline
// `animation-delay`. That write lands on top of the AUTHORED delay and erases
// it: a part written to arrive late started immediately instead, measured on a
// real transition as a 2.2s delay replaced by -0.083s.
//
// Nothing needs recovering there. The move carries the animation's own clock
// across it (see @dom/staging preserveAnimations), so the mark says "this one
// is handled" and the recovery stands down for it. Consumed by the first cancel
// that follows, because one re-parent produces exactly one.
const expectedCancels = new WeakSet<HTMLElement>();

/**
 * Announce a re-parent that will cancel this element's animations, so
 * cancel-resume treats the cancel as expected instead of recovering from it.
 * The caller is responsible for the clock across its own move.
 */
export const expectAnimationCancel = (element: HTMLElement): void => {
  expectedCancels.add(element);
};

// Whether the element is running another animation of this transition than the one
// the event cancelled. The cancelled animation is already idle when the event
// is dispatched, so any live one of the transition's name is its successor.
const hasTransitionSuccessor = (element: HTMLElement, expectedName: string): boolean => {
  if (typeof element.getAnimations !== "function") return false;
  return element
    .getAnimations()
    .some(
      (animation) =>
        animation.playState !== "idle" &&
        animation.playState !== "finished" &&
        matchesTransitionAnimationName(
          (animation as { animationName?: string }).animationName ?? "",
          expectedName
        )
    );
};

// Where the element's own animation of this transition stands when a deadline
// passes without its `animationend`. A renderer stall longer than the deadline
// lets the overdue timer run before the rendering step that dispatches the
// end, so a missing end is not by itself a lost animation:
//   running  → still on its clock; `leftMs` of its active time remain.
//   finished → past its end; the end is queued for the next rendering step.
//   lost     → absent, idle or paused after the hold released: its signal is
//              gone and only a restart brings the move back.
export type TransitionClock =
  { state: "running"; leftMs: number } | { state: "finished" } | { state: "lost" };

export const readTransitionClock = (
  element: HTMLElement,
  expectedName: string
): TransitionClock => {
  if (typeof element.getAnimations !== "function") return { state: "lost" };
  const animation = element
    .getAnimations()
    .find(
      (candidate) =>
        (candidate.playState === "running" || candidate.playState === "finished") &&
        matchesTransitionAnimationName(
          (candidate as { animationName?: string }).animationName ?? "",
          expectedName
        )
    );
  if (!animation) return { state: "lost" };
  if (animation.playState === "finished") return { state: "finished" };
  const timing = animation.effect?.getComputedTiming();
  const localTime = timing?.localTime;
  const endTime = timing?.endTime;
  if (typeof localTime !== "number" || typeof endTime !== "number") return { state: "lost" };
  const leftMs = endTime - localTime;
  return leftMs > 0 ? { state: "running", leftMs } : { state: "finished" };
};

export interface CancelResumeConfig {
  element: HTMLElement;
  // The compiled animation name this element runs; cancels of any other name
  // (a decorator's, a foreign transition's) are ignored.
  expectedName: string;
  // The variant's timing, for the resume clamp and the rejoin delay.
  motion: VariantMotion;
  // Whether recovery may still act: the transition is current, the element is
  // live, and no swipe committed it out. A dead participant terminates.
  isLive: () => boolean;
  budgetUsed: () => number;
  spendBudget: () => void;
  // Budget spent, clock past the end, or not live. The active scope resolves
  // its task; a pure-resume participant does nothing.
  onTerminal: () => void;
  // The lease writer for the rejoin delay (the engine instance's token), so
  // ownership holds end-to-end instead of falling back to the global stake.
  writer?: symbol;
}

// Wire cancel-resume liveness on ONE compiled-CSS participant. WebKit silently
// cancels a running compositor animation when a sibling commit churns the
// layer (a Suspense fallback mounting mid-transition); the animation fires
// `animationcancel` and NEVER `animationend`. Rather than replay from the
// start (a visible jump) or resolve early (a single-frame cut), this
// re-establishes the compiled animation rejoined to its ORIGINAL timeline: the
// standard drop-reflow-restore trick plus an inline `animation-delay` that
// rewinds the clock to where the cancel landed (negative past the delay phase,
// so the resume picks up mid-transition and ends on the original schedule).
export const wireCancelResume = (config: CancelResumeConfig) => {
  const { element, expectedName, motion } = config;
  // True only during our own drop-reflow-restore mutation, so a synchronous
  // cancel/start the real compositor emits from it is ignored (jsdom fires
  // neither, but the guard keeps the browser path re-entrancy-safe).
  let midRestart = false;
  // Whether this recovery has written an inline rejoin delay that outlives it
  // if not cleaned: an interrupt (a NEW transition superseding this one on the
  // same element) tears the controller down before COMPLETED runs its own
  // clearInlineAnimation, so detach must restore the delay itself — otherwise
  // the next transition inherits the stale negative delay and starts mid-way.
  let wroteRejoinDelay = false;

  // Standard restart trick (drop → reflow → restore the compiled rule), with
  // one of three treatments for the inline rejoin delay:
  //   "keep"  — leave it untouched (a plain restart of an animation that never
  //             entered its active phase, so there's no rejoin delay to manage);
  //   "set"   — write the negative rejoin delay that resumes mid-transition;
  //   "clear" — strip any rejoin delay (a watchdog full-restart from `from`).
  const restart = (delay: { mode: "keep" | "clear" } | { mode: "set"; seconds: number }) => {
    midRestart = true;
    // The `animation` shorthand resets every longhand, so the drop below erases
    // an inline `animation-delay` along with the animation. Read (and lease) the
    // delay BEFORE it: afterwards the consumer's own value is already gone, and
    // the lease would capture, then restore, an empty one.
    const inlineDelay = element.style.animationDelay;
    if (delay.mode === "set") trackInlineWrite(element, "animation-delay", config.writer);
    element.style.animation = "none";
    void element.offsetWidth;
    element.style.removeProperty("animation");
    if (delay.mode === "clear") {
      element.style.removeProperty("animation-delay");
      wroteRejoinDelay = false;
    } else if (delay.mode === "set") {
      element.style.animationDelay = cssSeconds(delay.seconds);
      wroteRejoinDelay = true;
    } else {
      element.style.animationDelay = inlineDelay;
    }
    midRestart = false;
  };

  const onCancel = (event: AnimationEvent) => {
    if (midRestart) return;
    // A head tier fires under a suffixed keyframe name (`<name>-gov`,
    // `<name>-deskhead`) — same transition, same resolver.
    if (
      event.target !== element ||
      !matchesTransitionAnimationName(event.animationName, expectedName)
    ) {
      return;
    }
    // The engine's own re-parent, already compensated by whoever moved it.
    if (expectedCancels.has(element)) {
      expectedCancels.delete(element);
      return;
    }
    // A CANCEL WITH A SUCCESSOR IS A SWAP, NOT A LOSS.
    //
    // The recovery exists for an element left with NO transition animation. When
    // the cancelled one has already been replaced by another of the same
    // transition (the rule matching it changed: a head tier's suffixed keyframes
    // swapped for the bare ones, or the restart below), the element is still
    // moving and there is nothing to put back.
    //
    // The restart below is itself such a swap, and the browser does not tell
    // us so in time: dropping the animation cancels the running one inside the
    // synchronous reflow, but Blink dispatches that `animationcancel` on the
    // NEXT frame, after `midRestart` has long been cleared. Read as a fresh
    // loss, it restarted again, which cancelled the animation it had just
    // made, one frame at a time, until the budget ran out and the transition was
    // resolved as dead. Traced on desktop Chrome: a pop's head swap at the
    // release became five cancels on five consecutive frames and a COMPLETED
    // flip 80ms into a 700ms transition.
    if (hasTransitionSuccessor(element, expectedName)) return;
    if (!config.isLive() || config.budgetUsed() >= RESUME_BUDGET) {
      config.onTerminal();
      return;
    }
    // The ACTIVE-phase time elapsed at cancel, straight from the event (CSS
    // Animations spec: animationcancel.elapsedTime is the active duration
    // elapsed, EXCLUDING delay — 0 if cancelled while still delaying, and
    // it already accounts for a negative rejoin delay on a re-cancel). This
    // is the authoritative resume point: the old performance.now()-since-
    // animationstart bookkeeping re-added `motion.delay` and, for a POSITIVE
    // delay, made a mid-active cancel wait the delay out all over again.
    const activeElapsedMs = Math.max(0, event.elapsedTime * 1000);
    const durationMs = motion.duration * 1000;
    // durationMs > 0 guard: a duration-0 variant (delay-only authoring) would
    // otherwise read `0 >= 0` as finished and skip its remaining delay — it
    // must take the replay path below instead.
    if (durationMs > 0 && activeElapsedMs >= durationMs) {
      // Past the active end — the compiled rest rule owns the pose.
      config.onTerminal();
      return;
    }
    config.spendBudget();
    if (activeElapsedMs <= 0) {
      // Cancelled during the delay (or exactly at active start): nothing of
      // the active phase was presented, so replay delay + motion from the
      // top. ACCEPTED trade-off: the event carries no delay-phase position
      // (elapsedTime is active-only, 0 while delaying), so the authored delay
      // replays in full rather than resuming its remainder — visually
      // seamless (the from-pose showed throughout the delay and keeps
      // showing), merely late for pathologically long authored delays.
      // Preserving the exact position would need the wall-clock bookkeeping
      // whose delay-double-count bug this event-based model replaced.
      restart({ mode: "keep" });
      return;
    }
    // Resume INTO the active phase: a negative delay of the elapsed active
    // time, and NO re-delay (the browser already consumed the authored delay).
    restart({ mode: "set", seconds: -activeElapsedMs / 1000 });
  };

  return {
    // Attach is explicit so the active scope can construct the controller (the
    // watchdog needs its fullRestart) without wiring the listener on the
    // player-driven path, where it'd catch the join's own `animation: none`.
    attach: () => {
      element.addEventListener("animationcancel", onCancel);
    },
    detach: () => {
      element.removeEventListener("animationcancel", onCancel);
      // Restore the rejoin delay to the consumer's original (via the lease) so
      // an interrupt never bleeds this transition's clock offset into the next.
      if (wroteRejoinDelay) {
        clearInlineAnimation(element, ["animation-delay"], config.writer);
        wroteRejoinDelay = false;
      }
    },
    // Watchdog full-restart: replay from the compiled `from` on a fresh clock,
    // dropping any rejoin delay.
    fullRestart: () => {
      restart({ mode: "clear" });
    }
  };
};
