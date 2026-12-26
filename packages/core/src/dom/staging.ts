// MOVING AN ELEMENT INTO A STAGING LAYER.
//
// flemo lifts elements out of their screens twice, for the same reason and by
// the same means. A morph's shared element travels in the transition layer (see
// @morph/morphLayer); a matched shared bar's <Part> cross-fades in the part
// layer (see @screen/partLayer). A screen clips its descendants, covers what it
// replaces, and drags its contents along when it slides — all three are
// properties of being a DESCENDANT, so for the transition the element stops being
// one.
//
// What both moves need is here, once. It lives in @dom because the two callers
// sit on opposite sides of a dependency edge: @morph already imports
// @core/engine, so an engine-driven staging runtime cannot reach back into
// @morph without closing a cycle.

export interface StagingRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * A viewport rect in a staging layer's own coordinates.
 *
 * The layer can sit inside a transformed ancestor (a demo bezel, a scaled
 * preview), in which case a px it is positioned by is not a px on the glass.
 * Its measured rect against its laid-out size gives the ratio, so a transition is
 * expressed in the space it is actually staged in.
 */
// THE LAID-OUT SIZE IS ROUNDED. THE PAINTED ONE IS NOT.
//
// `offsetWidth` is a whole number of pixels; `getBoundingClientRect` is not. So
// a layer whose LAYOUT width is fractional — a stage sized by `aspect-ratio`
// against a viewport that is not a round number, which is every phone with a
// collapsing toolbar — reports a ratio of up to half a pixel where there is no
// transform at all. That ratio is then divided into every rect staged through
// it, and half a pixel over a 342px layer inflates a 314px arrival by 0.46px.
//
// What that looks like is the transition ending half a pixel wide of where the
// element rests and stepping there in one frame at the landing. Device-measured
// on an iPhone at 3x: the detail's meta line landed 0.94px high and dropped.
// It does not show on a whole-pixel layout, which is why every desktop window
// and every headless viewport had been clean.
//
// Rounding can only ever be half a pixel, so anything inside that is rounding
// rather than a scale. A real transform that lands inside it is a scale of
// under 0.15% on a 342px box, which is not a scale anyone authored.
const untransformedScale = (painted: number, laidOut: number): number => {
  if (laidOut <= 0) return 1;
  if (Math.abs(painted - laidOut) <= 0.5) return 1;
  return painted / laidOut || 1;
};

export const intoLayerSpace = (rect: StagingRect, layer: HTMLElement): StagingRect => {
  const box = layer.getBoundingClientRect();
  const scaleX = untransformedScale(box.width, layer.offsetWidth);
  const scaleY = untransformedScale(box.height, layer.offsetHeight);
  return {
    x: (rect.x - box.left) / scaleX,
    y: (rect.y - box.top) / scaleY,
    width: rect.width / scaleX,
    height: rect.height / scaleY
  };
};

// A CSS animation belongs to an element's PLACE in the document. Take the node
// out of the tree and every animation on it is canceled; put it back and they
// start over from zero.
//
// A transition does exactly that, twice: the real element is hoisted into its
// staging layer when it leaves, and returned when it lands. Whatever the
// consumer put INSIDE that element comes along for the ride — a `<Part>`, a
// spinner, a fade of their own — and every one of those replays on landing, a
// beat after it had already finished. Which reads as the content blinking out
// and coming back at the exact moment the transition settles.
//
// So the clocks travel with the node. Before the move each animation's time is
// recorded; after it, the same animation is seeked back to where it was. A
// finished one lands finished, a paused one stays where the hold left it, and
// one still running picks up mid-stride.

interface SavedTime {
  time: number;
}

// Only CSS animations are addressed here. A script-driven Animation object
// (Web Animations, a motion library) is not bound to the element's presence in
// the document the same way, and is left alone.
function animationName(animation: Animation): string | null {
  const name = (animation as unknown as { animationName?: unknown }).animationName;
  return typeof name === "string" && name.length > 0 ? name : null;
}

// `AnimationEffect` has no `target` in the DOM lib — it is on `KeyframeEffect`,
// which is what every CSS animation's effect actually is.
function targetOf(animation: Animation): Element | null {
  const effect = animation.effect as KeyframeEffect | null;
  const target = effect?.target ?? null;
  return target instanceof Element ? target : null;
}

function currentTimeOf(animation: Animation): number | null {
  const time = animation.currentTime;
  return typeof time === "number" ? time : null;
}

// The key has to survive the move, so it cannot be the element itself in every
// case — a clone is a different node. Document order inside the subtree plus
// the animation's name identifies it: the tree is not being rewritten by the
// move, only re-parented.
function indexOf(root: Element): Map<Element, number> {
  const index = new Map<Element, number>();
  index.set(root, 0);
  let next = 1;
  for (const node of root.querySelectorAll("*")) index.set(node, next++);
  return index;
}

// ASKING IS A STYLE RECALCULATION, AND A TRANSITION ASKS ONCE PER PARTICIPANT.
//
// `getAnimations` has to resolve style before it can answer, so its cost is
// whatever the frame has dirtied since the last time style was clean. On the
// frame a tap starts, every participant stages in turn — write, move, write —
// so the first participant's question is cheap and each one after it pays for
// the writes before it. Measured in Chrome on a warm push of the composition
// bench: four asks at 0.2ms, then one at 3.8ms that found nothing at all, then
// one at 3.6ms, out of a frame that has about eight to spend at 120Hz.
//
// So the answer is taken for the whole document at once and shared by every
// participant that asks inside the same task. One resolution instead of one
// per participant; the snapshot is dropped on the next microtask, and by the
// caller itself across the re-parent it performs, because that is the one
// event that makes it stale.
let snapshot: Map<Element, Animation[]> | null = null;

const dropSnapshot = (): void => {
  snapshot = null;
};

const animationsIn = (root: Element): Animation[] => {
  const document = root.ownerDocument;
  /* v8 ignore next -- a host without the API is handled by the caller. */
  if (typeof document.getAnimations !== "function") return [];
  if (!snapshot) {
    snapshot = new Map();
    for (const animation of document.getAnimations()) {
      const target = targetOf(animation);
      if (!target) continue;
      const list = snapshot.get(target);
      if (list) list.push(animation);
      else snapshot.set(target, [animation]);
    }
    queueMicrotask(dropSnapshot);
  }
  const found: Animation[] = [];
  for (const [target, animations] of snapshot) {
    if (target === root || root.contains(target)) found.push(...animations);
  }
  return found;
};

function collect(root: Element, includeRoot: boolean): Map<string, SavedTime> {
  const saved = new Map<string, SavedTime>();
  if (typeof root.ownerDocument.getAnimations !== "function") return saved;

  const index = indexOf(root);
  for (const animation of animationsIn(root)) {
    const target = targetOf(animation);
    if (!target) continue;
    if (target === root && !includeRoot) continue;
    const name = animationName(animation);
    const position = index.get(target);
    if (name === null || position === undefined) continue;
    const time = currentTimeOf(animation);
    if (time === null) continue;
    saved.set(`${position}|${name}`, { time });
  }
  return saved;
}

export interface PreserveAnimationsOptions {
  /**
   * Carry the root element's OWN animations across the move too.
   *
   * Off by default, which is what a morph needs: the runtime writes the root's
   * animation itself on both sides of the move and must stay its only author.
   * A staged `<Part>` is the opposite case — the compiled part rule animates the
   * part element itself, and that rule matches on name/status/active with no
   * structural term, so the move restarts the very animation the transition is
   * being watched for.
   */
  includeRoot?: boolean;
}

export interface AnimationClocks {
  /** How many animations were running, so a caller can skip a pointless restore. */
  size: number;
  /** Seek the same animations under `target`, in place of the element read. */
  restore: (target: Element) => void;
}

/**
 * Read the animation clocks of `root`, to put back once it has moved or another
 * element has taken its place. Restore in the same frame: the times are the ones
 * of the moment they were read.
 */
export function captureAnimationClocks(
  root: Element,
  { includeRoot = false }: PreserveAnimationsOptions = {}
): AnimationClocks {
  const saved = collect(root, includeRoot);
  return {
    size: saved.size,
    restore: (target) => {
      // The move is what invalidates the shared answer: it cancels and re-creates
      // the animations this is here to carry.
      dropSnapshot();
      if (saved.size > 0) seek(target, saved, includeRoot);
    }
  };
}

function seek(root: Element, saved: Map<string, SavedTime>, includeRoot: boolean): void {
  const index = indexOf(root);
  for (const animation of animationsIn(root)) {
    const target = targetOf(animation);
    if (!target) continue;
    if (target === root && !includeRoot) continue;
    const name = animationName(animation);
    const position = index.get(target);
    if (name === null || position === undefined) continue;
    const previous = saved.get(`${position}|${name}`);
    if (!previous) continue;
    try {
      animation.currentTime = previous.time;
    } catch {
      // A seek can be refused (an animation with no resolved timeline yet).
      // Restarting is the wrong result but not a broken one, so it stands.
    }
  }
}

/**
 * Move an element without restarting the animations inside it.
 *
 * Returns HOW MANY it had to carry, because asking is the expensive half: each
 * `getAnimations({ subtree: true })` forces a style recalculation, and a transition
 * lands with every one of its participants asking twice in the same frame.
 * Measured on the reference grid, that frame ran 75ms. A caller that already
 * knows the answer is zero can skip the question entirely.
 */
export function preserveAnimations(
  root: Element,
  move: () => void,
  options: PreserveAnimationsOptions = {}
): number {
  const clocks = captureAnimationClocks(root, options);
  move();
  clocks.restore(root);
  return clocks.size;
}
