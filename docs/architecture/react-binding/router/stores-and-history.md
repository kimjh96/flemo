# Stores and history

Create one `FlemoStores` bundle per Router through core's `createRouterScope`. Seed it in a `useState` initializer so zustand supplies it to React as the SSR snapshot. A `<RouterScopeProvider>` above a root Router may host the bundle for inspector access; nested Routers always own a local bundle.

`history="browser"` is the default, including for nested Routers. It drives `window.history` through a keyed `HistoryDriver`. `createDriver` can override it, for example with a locale wrapper. `history="memory"` uses an isolated stack.

A nested browser Router derives its key from the parent key and enclosing screen's entry id. Unlike useId, this key is stable on re-entry. Its scope persists across destruction/recreation so browser Back into its zone resumes the same stack. `seedRouterEntry` stamps the mount entry.

`HistoryListener` is a thin popstate-to-navigation bridge; core's `ensureScopeHistorySync` owns the logic.

## Scope creation details

A resumed persisted scope is brought to rest: navigation status becomes `IDLE`, the transition task id is cleared, and the pending index is reset to the current index. The sync's convergence pass then walks to the entry the browser actually re-entered.

When seeding, the root frame adopts the identity recorded for its entry. The traversal recorder's frame for this router key and pathname is checked first, and the live `history.state` is used only when nothing was recorded. Recorded-first adoption keeps a Router that mounts during a rapid forward run seeded at the entry where the run crossed into its zone, not at the run's current position.

The first client render must match the server's render. A hydrating binding therefore passes `deferEntryAdoption` and calls `adoptEntryIdentity(scope)` once hydration has finished. That call does nothing in these cases: on the server, for a memory scope, when the stack holds more than the seed, when the seed is no longer `"root"`, or when the entry has no frame id.

Every scope gets its own self-pop guard, memory scopes included. Both backends mount the history sync, so `driver.back()` commits the pop either way. Each scope also carries a `life.alive` flag. The binding sets it to false on unmount, and queued navigation and traversal tasks abort on arrival if their Router is gone.
