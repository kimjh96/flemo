# Stores and history

Create one `FlemoStores` bundle per Router through core's `createRouterScope`. Seed it in a `useState` initializer so zustand supplies it to React as the SSR snapshot. A `<RouterScopeProvider>` above a root Router may host the bundle, built by core's `createHostedScope`, for inspector access; nested Routers always own a local bundle. Core's `resolveRouterIdentity` decides whether a Router adopts the bundle above it, which key it writes history under, and whether its scope persists.

`history="browser"` is the default, including for nested Routers (core's `usesMemoryHistory`). It drives `window.history` through a keyed `HistoryDriver`. Core's `createRouterDriver` builds that driver, and `createDriver` can override it, for example with a locale wrapper. `history="memory"` uses an isolated stack.

A nested browser Router derives its key from the parent key and enclosing screen's entry id. Unlike useId, this key is stable on re-entry. Its scope persists across destruction/recreation so browser Back into its zone resumes the same stack. `stampRouterEntry` stamps the mount entry through `seedRouterEntry`.

`HistoryListener` is a thin popstate-to-navigation bridge; core's `ensureScopeHistorySync` owns the logic.

## Scope creation details

A resumed persisted scope is brought to rest: navigation status becomes `IDLE`, the transition task id is cleared, and the pending index is reset to the current index. The sync's convergence pass then walks to the entry the browser actually re-entered.

When seeding, the root frame adopts the identity recorded for its entry. The traversal recorder's frame for this router key and pathname is checked first, and the live `history.state` is used only when nothing was recorded. Recorded-first adoption keeps a Router that mounts during a rapid forward run seeded at the entry where the run crossed into its zone, not at the run's current position.

The first client render must match the server's render. A hydrating binding therefore passes `deferEntryAdoption`: the seed keeps the id `"root"` and carries the entry's identity beside it as `pendingIdentity`, read once when the scope is created. The binding calls `adoptEntryIdentity(scope)` once hydration has finished, and that call applies it. It does nothing in these cases: for a memory scope, when the stack holds more than the seed, when nothing is pending, or when the entry's own id is `"root"`.

Adoption is a rename, not another screen. A hydration seed has a `renderKey` that the rename keeps, and a binding keys the screen on the selector's `screenKey`, which is `renderKey ?? id`, so the server's DOM and the mounted component survive a reload of a pushed entry. The render key is never `"root"`: Back from the reloaded entry can put the stack's real first entry, whose id is `"root"`, in the seed's place, and a shared key would hand it the reloaded screen's state. Nothing derived from `pendingIdentity` may reach the markup, because the server cannot know it.

A nested Router builds its router key and `zoneEntryId` from the enclosing entry's pending id when there is one. Its driver and scope are created once, during hydration, so a key built from `"root"` would miss the frames written before the reload.

Every scope gets its own self-pop guard, memory scopes included. Both backends mount the history sync, so `driver.back()` commits the pop either way. Each scope also carries a `life.alive` flag. The binding sets it to false on unmount, and queued navigation and traversal tasks abort on arrival if their Router is gone.
