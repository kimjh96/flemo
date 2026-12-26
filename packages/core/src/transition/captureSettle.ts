import { writeInlineDecls } from "@transition/animateInline";
import { declsOf, propertiesOf } from "@transition/keyframeDecls";

// A release settles on a CSS transition or a Web Animation. A CSS animation is
// the other thing an element can run, and `captureAnimationClocks` carries it.
const isSettle = (animation: Animation): boolean =>
  animation.playState === "running" && !("animationName" in animation);

/**
 * Read the release settle `replaced` is running, to continue it on the element
 * that takes its place.
 *
 * The new element gets the same path, length and curve, born as far in as the
 * old one had come: a clock written into a running animation afterwards can
 * cost it the compositor on WebKit. The end pose goes inline under it, as the
 * settle leaves it, so whatever ends the gesture clears it the same way.
 */
export default function captureSettle(replaced: HTMLElement): (arrived: HTMLElement) => void {
  // Optional because a host may lack it, as jsdom does.
  const running = replaced.getAnimations?.().filter(isSettle) ?? [];
  const settles = running.map((animation) => {
    const effect = animation.effect as KeyframeEffect;
    const timing = effect.getTiming();
    return {
      frames: effect.getKeyframes() as Keyframe[],
      timing: {
        ...timing,
        delay: Number(timing.delay) - Number(animation.currentTime),
        fill: "backwards" as const
      }
    };
  });
  return (arrived) => {
    for (const { frames, timing } of settles) {
      const end = frames[frames.length - 1]!;
      writeInlineDecls(arrived, declsOf(end, propertiesOf([end])));
      arrived.animate(frames, timing);
    }
  };
}
