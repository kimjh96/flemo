# Renderer

`Renderer.tsx` matches `histories` to `<Route>` declarations through `matchesPathname`/`getMatchedPathPattern`. Each rendered stack entry receives `ScreenContext` and `ParamsProvider`.

Each entry is keyed on `screenKey` from core's `createScreenSelector`, which is `renderKey ?? id`. Only a hydration seed has a render key, so taking its browser entry's id after hydration does not remount it (see [stores and history](../router/stores-and-history.md)). `ParamsProvider` takes the entry's params at mount and again when that adoption replaces them. A step updates the params through its dispatch instead.
