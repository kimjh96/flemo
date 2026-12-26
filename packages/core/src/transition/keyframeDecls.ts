import type { CssDecl } from "@transition/compileTransitionStyles";

/** Keyframes spell names in camelCase, which `setProperty` ignores without an error. */
export const toCssProperty = (property: string): string =>
  property.startsWith("--")
    ? property
    : property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

// These time a keyframe and are not styles. `computedOffset` is listed because
// a keyframe read back from an animation carries it.
const TIMING_MEMBERS: ReadonlySet<string> = new Set([
  "offset",
  "computedOffset",
  "easing",
  "composite"
]);

/** Read from every frame, because a frame may leave out a property another one animates. */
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
