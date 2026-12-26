import type { RouterTarget as CoreRouterTarget } from "@flemo/core";

/**
 * Router names, registered the same way routes and transitions are. Augment it
 * and `router: "app"` autocompletes and type-checks:
 *
 * ```ts
 * declare module "@flemo/react" {
 *   interface RegisterRouter {
 *     app: true;
 *     region: true;
 *   }
 * }
 * ```
 *
 * Leaving it empty is supported: a target then accepts any string, and a
 * mistyped name is caught in development instead of at compile time.
 */
export interface RegisterRouter {}

// A Router name in TARGET position. Before any augmentation it stays an open
// string (`string & {}` rather than `string`, so the keyword literals keep
// their autocomplete) — `name` has to work without a registry. Once names ARE
// registered, the registry becomes the closed set: a target that names no
// registered Router is a compile error instead of a runtime one.
//
// Same asymmetry as routes: `<Route path>` is unconstrained because it IS the
// declaration, while `push()` is checked against `RegisterRoute` because it
// REFERENCES one. So `<Router name>` stays `string`; only targets are checked.
export type RouterName = keyof RegisterRouter extends never ? string & {} : keyof RegisterRouter;

// Core's target with its names closed over this binding's registry.
export type RouterTarget = CoreRouterTarget<RouterName>;
