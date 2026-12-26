# Router initialization and committed configuration

These observations cover the supplied `packages/react/src/Router/Router.tsx`; no browser or automated validation was performed. See [stores and history](../stores-and-history.md), [scope publication](../scope-targeting-and-publication.md), and [hydration and lifetime](../hydration-lifetime-and-slots.md).

## Initial location and entry identity

Router defaults to `initPath="/"`, `defaultTransitionName="cupertino"`, browser history, and `strictRoutes=false`; core holds the first three defaults. A state initializer creates the browser driver once through core's `createRouterDriver`; memory mode does not invoke the `createDriver` factory. A hosted root passes no Router key to the factory; an independently owned Router passes its key.

Core's `resolveInitialLocation` makes this choice. Only a client root browser Router reads its initial pathname through the browser driver. Nested Routers and memory roots use `initPath`. It separates an embedded query from the chosen location before route matching. Search comes directly from `window.location.search` for a client root browser Router and from the chosen location's embedded query otherwise. The implementation therefore does not delegate every initial URL channel to a custom driver.

A `useSyncExternalStore` probe returns true for server and hydration snapshots and false for subsequent client snapshots. Router captures the initial value and passes it to `createRouterScope` as `deferEntryAdoption`. If deferred, a layout effect calls `adoptEntryIdentity(stores)`, keeping browser-history entry identity out of the hydration markup, where the server cannot know it. The screen stays mounted through the rename; see [stores and history](../stores-and-history.md) for the render key and the nested Router key.

The separate `data-flemo-router` identity remains withheld until a passive effect exposes it, as described in the hydration guide. Entry adoption and Router-marker exposure are distinct operations.

A passive effect stamps browser entries through core's `stampRouterEntry`, which does nothing without a browser driver, so memory mode has nothing stamped. Core's `resolveRouterIdentity` requests scope persistence only for a nested browser Router, and hosting only for a root Router, so the two never meet.

## History synchronization and committed configuration

The executable JSX mounts `HistoryListener` unconditionally inside the store provider, including for memory Routers. This conflicts with a preceding comment claiming memory Routers run no bridge. The inline explanation attributes the unconditional mount to synchronous driver-backed swipe commits; Router source alone does not verify the listener implementation or gesture timing.

The scope node stores `depth` at initialization. Its name is a navigation lookup key, separate from the derived history key. Duplicate ancestor names trigger a development warning from an effect; the source describes resolution as preferring the nearer matching Router. Renaming does not change the history key.

Scope configuration publishes in the insertion phase. The notifying default-transition store publishes in the layout phase only when its value changes. A descendant navigating from its own layout effect in the commit that changes the default can therefore still use the previous default. This documented residual timing window is distinct from the scope-node publication guarantee.

Transition, decorator, Part, and Morph registrations pass to `useTransitionStyles`. Router comments describe insertion-phase style installation, but the hook implementation is not supplied here. The default transition belongs to navigation, not an individual Route.
