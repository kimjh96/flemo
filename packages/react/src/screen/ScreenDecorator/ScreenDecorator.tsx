import { type ComponentPropsWithRef, useImperativeHandle, useRef } from "react";

import {
  decoratorAttributes,
  decoratorMap,
  pinRestingStatus,
  resolveTransition
} from "@flemo/core";

import useScreen from "@screen/useScreen";

import useNavigateStore from "@stores/useNavigateStore";

/**
 * The box a transition's decorator renders in, over this screen.
 *
 * It renders whatever `decoratorName` the screen's current transition sets,
 * and nothing when that transition sets none. A decorator is never selected
 * by an element, so this component takes no name of its own.
 */
function ScreenDecorator({ ref, style, ...props }: ComponentPropsWithRef<"div">) {
  const { id, isActive, isPrev, transitionName } = useScreen();

  const scopeRef = useRef<HTMLDivElement | null>(null);

  useImperativeHandle(ref, () => scopeRef.current!);

  const status = useNavigateStore((state) => pinRestingStatus(state.status, isPrev));

  // Quiet: ScreenMotion, beside it, reports an unregistered name after its
  // commit (see resolveTransition).
  const currentTransition = resolveTransition(transitionName, { quiet: true });
  const { decoratorName } = currentTransition;
  const decorator = decoratorMap.get(decoratorName!);

  if (!decorator) return null;

  return (
    <div
      ref={scopeRef}
      {...decoratorAttributes({
        name: decorator.name,
        ownerId: id,
        transitionName: currentTransition.name,
        status,
        isActive
      })}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        // No z-index, the way there has never been one. The decorator is
        // positioned and rendered after the scope, so tree order already paints
        // it over the screen's content, and a number here would demote whatever
        // consumer content used to outrank it at `auto` — the same regression
        // numbering the bars produced. It therefore does NOT reach a <Layer>
        // overlay, which is above it by design; a screen dimming with its own
        // sheet still bright is a real question and an open one.
        ...style
      }}
      {...props}
    />
  );
}

export default ScreenDecorator;
