// A NAME THAT RESOLVES TO NOTHING SHOULD SAY SO.
//
// Every registry in flemo is keyed by a name a consumer writes: a transition,
// a part transition, a decorator, a morph transition. Every lookup was total —
// a miss fell back to something inert and said nothing — so a typo, a
// forgotten `<Router transitions={...}>` entry, or a name built from data with
// a case nobody added produced an element that sits perfectly still while the
// DOM says everything is fine. That is the hardest kind of bug to see, because
// there is nothing to see.
//
// It cost a day here: the playground's `tether` case asked for a part
// transition named `chrome-tether`, the table that generates them had no row
// for it, and the detail's header simply appeared instead of animating. The
// attribute was on the element, the name was spelled right, and nothing in any
// build said a word.
//
// The library's own build preserves `process.env.NODE_ENV` (see the `define` in
// vite.config.mts), so the CONSUMER's bundler decides, exactly as
// `@flemo/react`'s devDiagnostics does.
declare const process: { env: { NODE_ENV?: string } };

// Read the expression itself, never `typeof process` first. Vite and webpack
// replace `process.env.NODE_ENV` with a string but provide no `process`, so a
// `typeof` guard is false in their dev servers and silences every warning. The
// read throws only where nothing replaced it and no `process` exists (a page
// loading the module unbundled), and that page counts as production.
const isDevEnvironment = (): boolean => {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
};

/**
 * Names already reported, so a lookup on every frame of every transition cannot
 * turn one mistake into a console full of them.
 */
const said = new Set<string>();

/* v8 ignore next 3 -- test hook: the set is module-global. */
export const resetDevWarningsForTesting = (): void => {
  said.clear();
};

/**
 * The gate, the dedupe and the destination, in one place.
 *
 * Every report below used to carry its own copy of these four lines, which is
 * one copy per report to keep in step: a warning that forgot the environment
 * check would ship to production, and one that forgot the set would fire on
 * every frame of every transition. The console IS the destination for all of them,
 * because each fires only on a consumer's own misconfiguration, which flemo
 * cannot fix for them, and only in development.
 */
const sayOnce = (key: string, message: string): void => {
  if (!isDevEnvironment() || typeof console === "undefined") return;
  if (said.has(key)) return;
  said.add(key);
  console.error(message);
};

/**
 * Say once, in development, that a name resolved to nothing.
 *
 * `key` is what makes it once — the name itself, scoped by the kind of thing
 * it was looked up in, so a part and a transition sharing a name are two
 * reports rather than one.
 */
export const warnUnregistered = (kind: string, name: string, remedy: string): void =>
  sayOnce(
    `${kind}:${name}`,
    `[flemo] No ${kind} is registered under "${name}", so nothing was applied. ${remedy}`
  );

/**
 * Say once, in development, that an authored easing string is not one CSS or
 * flemo knows.
 *
 * The same shape of bug as an unregistered name, and it hid for longer: an
 * `AnimationEasing` is typed as a string, every unknown one resolved to `ease`,
 * and the motion that came out was simply a different curve from the one
 * written. `linear(...)` and `cubic-bezier(...)` and even `ease-out` all went
 * that way. They are accepted now (see transition/easing.ts); this covers what
 * is left, which is a typo or a value from another library.
 */
export const warnUnknownEasing = (value: string): void =>
  sayOnce(
    `easing:${value}`,
    `[flemo] "${value}" is not an easing flemo or CSS knows, so \`ease\` was used instead. ` +
      "Pass a cubic-bezier tuple, one of flemo's named eases, or any CSS easing " +
      "(`ease-out`, `cubic-bezier(...)`, `steps(...)`, `linear(...)`)."
  );

/**
 * Say once, in development, that a morph's `exit` pose keeps its departure on
 * glass.
 *
 * A morph's `exit` is not a fade. The runtime pins the departing element at
 * that variant's END pose from the transition's first frame and holds it there
 * ("CUT FROM THE FIRST FRAME", attachMorph), because a window narrow enough to
 * be invisible is still a window a dropped frame can land in. So a pose that
 * does not reach `opacity: 0` is an instruction to keep painting the element
 * the transition is carrying away from.
 *
 * Every built-in preset writes `opacity: 0`, which reads as taste and is a
 * contract. Authored as `1` on this repository's own card-open page, a push hid
 * it (the growing card covers the cell) and a pop showed it: the full-bleed
 * page sat behind the shrinking card and was uncovered as it landed. Nothing
 * failed; it just looked wrong, for a day.
 */
export const warnDepartureNotHidden = (name: string, opacity: unknown): void =>
  sayOnce(
    `morph-exit:${name}`,
    `[flemo] The morph "${name}" keeps the element on the old screen visible: its \`exit\` variant ends with ` +
      `${opacity === undefined ? "no opacity" : `opacity ${String(opacity)}`}, and the element on the old screen ` +
      "stays at that style for the whole transition. Every preset ends `exit` at `opacity: 0`. Any other " +
      "value keeps rendering the element you are moving away from, which a push usually covers and a pop reveals."
  );

/**
 * Say once, in development, that a morph camera and its screen are both trying
 * to move the same transform.
 *
 * `carry: "screen"` IS that screen's motion for the transition, and two authors of
 * one transform is not a thing CSS composes: the camera supersedes the screen's
 * own pose rather than adding to it. The rule is in `zoom`'s own doc comment
 * ("PAIR IT WITH A STILL SCREEN TRANSITION") and there was no way to notice
 * breaking it except by watching the screen's authored slide disappear.
 */
export const warnCameraOverridesScreen = (name: string, transitionName: string): void =>
  sayOnce(
    `morph-camera:${name}:${transitionName}`,
    `[flemo] The morph "${name}" sets \`carry: "screen"\`, and the screen transition ` +
      `"${transitionName}" moves the screen itself. While the morph runs, \`carry: "screen"\` replaces ` +
      "that movement instead of adding to it, so the transition's own movement is lost. Use " +
      '`carry: "screen"` with a transition that keeps the screen still (`none`, or one that only fades).'
  );

export default warnUnregistered;
