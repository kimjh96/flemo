import {
  createElement,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  type ComponentPropsWithRef,
  type JSX,
  type PropsWithChildren
} from "react";

import { useStore } from "zustand";

import {
  attachMorph,
  MORPH_SLOT_ATTR,
  morphAttributes,
  pinRestingStatus,
  type MorphTransitionName
} from "@flemo/core";

import useScreen from "@screen/useScreen";

import useStores from "@stores/useStores";

import RouterIdContext from "../../RouterIdContext";

export interface MorphProps extends PropsWithChildren<ComponentPropsWithRef<"div">> {
  /**
   * The pairing key. The element with the same `layoutId` on the other
   * screen of a transition is the SAME element as far as the user can see, so
   * this one moves from there instead of appearing where it belongs.
   */
  layoutId: string | number;
  /**
   * A registered `createMorphTransition` name. Defaults to the built-in
   * `shared` preset, which authors no DURATION, so it runs for as long as
   * whatever screen transition is moving. Its curve is authored rather than
   * inherited: a screen's front-loaded fade would snap a shared element across
   * and leave it sitting there for the rest of the transition.
   */
  name?: MorphTransitionName;
  /**
   * The tag to render (default `div`). Props stay typed as a div's. A text
   * Morph rendered as `span` still needs a transformable box, usually
   * `display: block` or `inline-block`, with its font size and line height on
   * that box. Wrap structural tags (`li`, `td`) rather than becoming them.
   */
  as?: keyof JSX.IntrinsicElements;
}

/**
 * A shared element: one thing that exists on two screens.
 *
 * The element on the new screen moves, and the element on the old screen
 * disappears at once: from the transition's first frame it stays at the end
 * style of its morph transition's `exit` variant. The two never cross-fade. On
 * a pop the element on the new screen is the one on the screen being returned
 * to, which is the INACTIVE side, because `active` follows the stack rather
 * than the direction of travel.
 *
 * The element's BOX animates, so its subtree lays out at every intermediate size
 * instead of scaling. Give both ends the same children: whatever the element
 * on the new screen does not contain cannot move with it. Pair repeated text as a nested Morph
 * instead of leaving it as ordinary content inside a container Morph.
 *
 * A Morph asserts one identity. Put text that differs between the two screens
 * in `Part` elements beside it.
 *
 * During the transition the element is rendered ABOVE both screens, so whatever the
 * screens are doing cannot clip it, cover it, or move it along. It renders over
 * shared bars for the same reason, which an author cannot currently prevent.
 */
// The component is deliberately almost empty. Everything a morph does —
// pairing the two sides, measuring the travel, staging it in the transition layer,
// emitting the keyframes, riding the same hold the screens obey, putting the
// element back on landing — lives in @flemo/core's morph runtime, which reads
// what it needs off the DOM protocol. This is the whole React share of it:
// render a box, and register it before paint. A Solid or Svelte binding is the
// same twenty lines in its own dialect.
//
// The SLOT is why there are two elements. The runtime moves the inner one out
// for the transition, and React must never be asked to remove a node that is not
// where it left it: the slot stays put and takes that removal. It is
// `display: contents` at rest, so the consumer's layout sees only the box they
// wrote; the runtime gives it the element's measured size for the transition, so
// nothing reflows while the element is away.
function Morph({ ref, layoutId, name, as = "div", style, children, ...props }: MorphProps) {
  const { isActive, isPrev, navigateStore, routerId: screenRouterId, transitionName } = useScreen();
  const nearestRouterId = useContext(RouterIdContext);
  const stores = useStores();
  const store = navigateStore ?? stores.navigate;

  // Pinned here too: each status change re-runs the registration effect below.
  const status = useStore(store, (state) => pinRestingStatus(state.status, isPrev));

  const elementRef = useRef<HTMLDivElement | null>(null);
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      elementRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref]
  );

  // A layout effect, because the contract is "registered before the browser
  // paints the frame this element mounted in": the runtime measures the arrival
  // and stages it inside this window, so a morph never shows one frame of the
  // element sitting at its destination.
  //
  // Re-registering on every status change is intentional and cheap. It is what
  // lets a screen that was never frozen (a shallow-freeze session, a live
  // previous screen) still take its side of a pop, since nothing else would
  // tell the runtime the transition had begun.
  // Whether this element is inside a screen at all (see core's morphAttributes).
  const owns = !!navigateStore;

  useLayoutEffect(() => {
    const element = elementRef.current;
    /* v8 ignore next -- the ref is set in the same commit the effect runs in;
       the guard is for a consumer rendering `as` into something React does not
       give a node for. */
    if (!element) return;
    return attachMorph(element, {
      layoutId,
      name,
      navigateStore: store,
      // Handed over rather than stamped: the runtime writes it onto the element
      // only where the DOM cannot answer for it (see AttachMorphOptions).
      ownership: owns ? { status, active: isActive } : null
    });
  }, [layoutId, name, owns, store, status, isActive]);

  return createElement(
    as,
    { [MORPH_SLOT_ATTR]: "", style: { display: "contents" } },
    createElement(
      as,
      {
        ref: setRef,
        ...morphAttributes({
          name,
          enclosingScreen: owns
            ? { transitionName, routerId: screenRouterId ?? nearestRouterId ?? undefined }
            : null
        }),
        style,
        ...props
      },
      children
    )
  );
}

export default Morph;
