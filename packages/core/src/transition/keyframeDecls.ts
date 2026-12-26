import type { CssDecl } from "@transition/compileTransitionStyles";

/** A keyframe's property name as a style declaration spells it. */
export const toCssProperty = (property: string): string =>
  property.startsWith("--")
    ? property
    : property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

// The members of a keyframe that only time it. `computedOffset` is on the ones
// read back from an animation.
const TIMING_MEMBERS: ReadonlySet<string> = new Set([
  "offset",
  "computedOffset",
  "easing",
  "composite"
]);

/** The properties a path animates, without the members that only time it. */
export const propertiesOf = (frames: readonly Keyframe[]): string[] => [
  ...new Set(
    frames.flatMap((frame) => Object.keys(frame).filter((member) => !TIMING_MEMBERS.has(member)))
  )
];

export const declsOf = (frame: Keyframe, properties: readonly string[]): CssDecl[] =>
  properties.map((property) => ({
    property: toCssProperty(property),
    value: String(frame[property])
  }));
