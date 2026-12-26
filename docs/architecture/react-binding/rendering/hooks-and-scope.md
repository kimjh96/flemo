# Hooks and scope coordination

- Navigation: `useNavigate`, `usePathname`, `useStep`.
  - Core decides who holds a step's params. `subscribeStepParamsRestore` restores them only for the active screen, and `subscribeOutsideScreenStep` reports them only to a `useStep` outside every screen.
- Screen identity/role: `useScreen`.
  - Core's `resolveElementOwner` picks the Router a Part or Morph follows: the enclosing screen's, or the nearest one outside every screen.
- Parameters: `useParams`.
- Store hooks: `useHistoryStore` and others use zustand selectors over the scope bundle.
- Keyboard detection: `useViewportScrollHeight` hides bottom chrome.

Core's `getScopeAnimHoldCoordinator` provides a per-scope coordinator singleton in a WeakMap keyed by the navigate store. Nested Routers must never share a pop pair-release group. `animHoldGroupKey` adds the navigation's task id, so two pops in a row do not share a group either.
