// Development-only diagnostics for consumer mistakes flemo can detect but must
// never crash a production app over.
//
// The library's own build preserves `process.env.NODE_ENV` rather than folding
// it to "production" (see the `define` in vite.config.mts), so the CONSUMER's
// bundler decides. `process` is not in the DOM lib and this package pulls no
// node types into its published typings, so declare the single field it reads.
declare const process: { env: { NODE_ENV?: string } };

// Read the expression itself, never `typeof process` first. Vite and webpack
// replace `process.env.NODE_ENV` with a string but provide no `process`, so a
// `typeof` guard is false in their dev servers and silences every diagnostic.
// The read throws only where nothing replaced it and no `process` exists (a
// page loading the module unbundled), and that page counts as production.
function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

// A recoverable mistake: report it loudly in development, then carry on. Used
// where flemo can still do something sensible (and where changing the outcome
// would break existing apps).
export function devWarn(message: string): void {
  if (!isDevEnvironment() || typeof console === "undefined") return;
  // The console IS the destination: this only ever fires on a consumer
  // misconfiguration flemo cannot fix for them, and only in development.
  console.error(`[flemo] ${message}`);
}

// An unrecoverable mistake: nothing sensible can be done, so fail at the call
// site in development (the stack points straight at the offending navigation).
// Production keeps the pre-existing behavior — the caller treats a return as
// "do nothing" — because throwing there would turn a mis-typed Router name
// into a white screen.
export function devFail(message: string): void {
  if (!isDevEnvironment()) return;
  throw new Error(`[flemo] ${message}`);
}
