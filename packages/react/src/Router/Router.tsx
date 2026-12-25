import {
  Children,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useInsertionEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PropsWithChildren,
  type ReactElement,
  type ReactNode
} from "react";

import {
  adoptEntryIdentity,
  createBrowserHistoryDriver,
  createRouterScope,
  seedRouterEntry,
  startFlemoRuntime,
  isServer,
  type HistoryDriver,
  type MorphTransition,
  type PartTransition,
  type Decorator,
  type Transition,
  type TransitionName
} from "@flemo/core";

import HistoryListener from "@history/HistoryListener";

import Renderer from "@renderer/Renderer";

import { LayerHostContext } from "@screen/LayerContext";
import MorphLayer from "@screen/MorphLayer";
import PartLayer from "@screen/PartLayer";
import ScreenContext from "@screen/ScreenContext";

import ScreenViewportContext from "@screen/ScreenViewportContext";

import useTransitionStyles from "@transition/styles";

import { devWarn } from "@utils/devDiagnostics";

import Route, { type RouteProps } from "@Route";
import StoreContext, { type FlemoStores } from "@stores/StoreContext";

import RouterDepthContext from "../RouterDepthContext";
import RouterIdContext from "../RouterIdContext";
import RouterScopeContext, { type RouterScopeNode } from "../RouterScopeContext";
import { findDuplicateNamedAncestor } from "../RouterTarget";
import Slot from "../Slot";

import type { Path } from "path-to-regexp";

// Find a <Slot> in the layout tree and return its <Route> children — the route
// declarations to seed and match against. The Slot may sit anywhere in the
// static JSX the Router receives (nested in layout divs is fine), so walk
// recursively. null when there's no Slot: the Router then treats its own
// children as the routes (the bare, full-viewport form).
function findSlotRoutes(node: ReactNode): ReactElement<RouteProps>[] | null {
  let routes: ReactElement<RouteProps>[] | null = null;
  Children.forEach(node, (child) => {
    if (routes || !isValidElement(child)) return;
    if (child.type === Slot) {
      routes = Children.toArray((child.props as PropsWithChildren).children).filter(
        isValidElement
      ) as ReactElement<RouteProps>[];
      return;
    }
    const nested = (child.props as PropsWithChildren).children;
    if (nested) {
      const found = findSlotRoutes(nested);
      if (found) routes = found;
    }
  });
  return routes;
}

interface RouterProps {
  /**
   * A stable identity for cross-Router navigation: `useNavigate({ router:
   * "app" })` and `push(path, params, { router: "app" })` run against the
   * `<Router name="app">` that ENCLOSES the call. Resolution searches the
   * current Router and its ancestors, never a sibling. Names must be unique
   * within one chain of nested Routers; a duplicate is reported in development.
   */
  // Purely a lookup key — it is NOT the internal `routerKey` that namespaces
  // `history.state` (that one is derived, see below), so renaming a Router
  // never orphans its frames. Consumer-provided, therefore stable across SSR
  // and hydration by construction.
  name?: string;
  /**
   * Upgrades the "this Router does not declare that route" development warning
   * to a thrown error for navigations that leave the target implicit. Explicit
   * `router:` targets always throw in development; plain `push` and `replace`
   * calls stay warn-only until this is set.
   */
  strictRoutes?: boolean;
  /** The path this Router's stack starts at (default `"/"`). */
  initPath?: string;
  /**
   * The transition every navigation in this Router uses unless it passes its own
   * `transitionName` (default `"cupertino"`). There is no per-`Route`
   * transition: motion belongs to the navigation, not the destination.
   */
  defaultTransitionName?: TransitionName;
  /**
   * Screen transitions from `createTransition` or `createRawTransition` that
   * this Router can name. Registering compiles their keyframes.
   */
  transitions?: Transition[];
  /**
   * Decorators from `createDecorator` or `createRawDecorator`. A decorator is
   * reached only through a transition's `decoratorName`, never by an element.
   */
  decorators?: Decorator[];
  /**
   * Part transitions from `createPartTransition` or `createRawPartTransition`,
   * reached by name from a `Part` under any screen transition.
   */
  partTransitions?: PartTransition[];
  /**
   * Morph transitions from `createMorphTransition` or
   * `createRawMorphTransition`, reached by name from a `Morph`.
   */
  // They compile to no CSS — a shared element's keyframes need two rects that
  // only a transition produces — so registering one is purely making its name
  // resolvable to the runtime.
  morphTransitions?: MorphTransition[];
  /**
   * Which history backend this Router drives. `"browser"` (default) reads and
   * writes `window.history`, so the URL and browser back/forward work inside it
   * even when the Router is nested. `"memory"` keeps an isolated in-memory stack
   * that never touches `window.history`, the URL, or browser back. History mode
   * is independent of nesting: nesting only controls the contained box.
   */
  history?: "browser" | "memory";
  /**
   * Overrides the browser history backend. Receives this Router's key, for state
   * namespacing, and returns a `HistoryDriver`. Use it for a locale-aware
   * wrapper that maps a URL prefix while the Router stays in unprefixed path
   * space. Ignored when `history` is `"memory"`.
   */
  createDriver?: (routerKey?: string) => HistoryDriver;
  /**
   * Sizes the region box of a NESTED Router. A root Router renders no wrapper,
   * because its screens are fixed to the viewport.
   */
  className?: string;
  /** Sizes the region box of a nested Router. See `className`. */
  style?: CSSProperties;
  /**
   * Give this Router's screens their own `Layer` host instead of the
   * outermost screen's.
   *
   * By default every `Layer` in a chain of nested Routers renders in one host
   * owned by the outermost screen, so an overlay can cover the header or tab
   * bar an ancestor screen declared. A Router that runs as a self-contained app
   * inside another one, such as a preview, a demo or an embedded widget, wants
   * the opposite: its overlays belong inside its own box. Set `ownsLayers` on
   * that Router and its outermost screen hosts the `Layer`s of everything
   * inside it, clipped to its region like the rest of its screens.
   */
  ownsLayers?: boolean;
}

// useLayoutEffect warns when rendered on the server; the server never needs the
// flip anyway (scopes start alive), so fall back to useEffect there.
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

// The three arguments of the hydration probe below. `useSyncExternalStore`
// calls the server snapshot on the server and on the HYDRATION render, and the
// client snapshot on every render after it, which is exactly the question
// "is this the render that has to match the server HTML". Nothing ever
// notifies, so the subscribe is a no-op that returns its own unsubscribe.
const subscribeToNothing = () => () => {};
const notHydrating = () => false;
const isHydrating = () => true;

// Publishes the Router's live configuration — the state it keeps OUTSIDE React
// (its scope-chain node), where descendants read it imperatively. Two
// constraints pin the timing, and only an insertion effect satisfies both:
//
//  - Not in RENDER. A render can be thrown away (a transition suspends and the
//    previously committed tree keeps running), and these targets outlive the
//    render, so a render-phase write publishes props no visible screen has:
//    renaming a Router inside a suspended transition made the STILL-DISPLAYED
//    screen resolve `router: "app"` against the unseen new name and throw.
//  - Before any LAYOUT EFFECT. React fires those bottom-up, so the Router's own
//    runs AFTER every descendant's — a guard navigating from useLayoutEffect
//    would read the previous commit's config for one commit. Insertion effects
//    all fire during the mutation phase, ahead of the whole layout pass, so the
//    parent's publication is already in place when a child's layout effect runs.
//
// (A descendant's own INSERTION effect is still ordered before this one, but
// those exist for style injection, not navigation.) No dependency array: the
// body is a handful of assignments, and skipping a commit is the failure mode
// this exists to prevent. The server runs no effects at all; the initial values
// come from the useState initializer / createRouterScope, so SSR is unaffected.
//
// Only for targets with NO subscribers: React forbids scheduling updates from
// an insertion effect, so anything that notifies (a store write) publishes in
// the layout phase instead — see the transition default in the body.
const publishRouterConfig = typeof window === "undefined" ? useEffect : useInsertionEffect;

const EMPTY_TRANSITIONS: Transition[] = [];
const EMPTY_DECORATORS: Decorator[] = [];
const EMPTY_PART_TRANSITIONS: PartTransition[] = [];
const EMPTY_MORPH_TRANSITIONS: MorphTransition[] = [];

// Stable context value so a nested Router's screens don't re-render on identity churn.
const CONTAINED_VIEWPORT = { contained: true };

// Interaction-warm cadence: how often the hold is renewed while interaction
// continues, and how long it survives past the last interaction — enough to
// bridge move -> tap -> the transition's own warm-up taking over, short enough
// that a walked-away user costs nothing lasting.
/**
 * Handles one navigation stack, its history, and the motion between its screens.
 *
 * Register every transition, decorator, part transition, and morph transition
 * the stack names here. A navigation runs against the NEAREST enclosing Router
 * unless it names another one, and only this Router's screens move: everything
 * outside its `Slot` stays mounted and still.
 *
 * Without a `Slot`, the Router's children ARE its routes and its screens fill
 * the viewport. With one, the routes go inside the `Slot` and the surrounding
 * layout persists across navigations.
 */
function Router({
  children,
  name,
  strictRoutes = false,
  initPath = "/",
  defaultTransitionName = "cupertino",
  transitions = EMPTY_TRANSITIONS,
  decorators = EMPTY_DECORATORS,
  partTransitions = EMPTY_PART_TRANSITIONS,
  morphTransitions = EMPTY_MORPH_TRANSITIONS,
  history = "browser",
  createDriver,
  className,
  style,
  ownsLayers = false
}: PropsWithChildren<RouterProps>) {
  // A <Router> rendered inside another is a nested transition region: it contains
  // its screens to its box. Detected via depth, NOT the store context, since a
  // parent Router already provides a (seeded) StoreContext to its descendants.
  // Nesting controls ONLY the contained rendering; the history backend is chosen
  // by the `history` prop, independent of depth.
  const depth = useContext(RouterDepthContext);
  // This Router's transition-boundary identity (see RouterIdContext). useId gives
  // page-load uniqueness, but its value encodes the component's position from
  // the HYDRATION ROOT — so a consumer whose server render root differs from
  // its client hydrate root (e.g. server renders <Html><App/></Html> while the
  // client hydrateRoot's just <App/> at #root) produces a DIFFERENT useId on
  // each side, and this id is the one flemo attribute that reaches the DOM
  // (data-flemo-router), so it surfaces as a hydration mismatch. The engine
  // only ever reads this attribute CLIENT-side (it scopes live transitions; SSR
  // never runs it), so the marker is withheld until after hydration: the
  // server and the first client render both emit nothing (a match), and an
  // effect exposes the id once mounted. Robust to any consumer's root config.
  const routerId = useId();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const exposedRouterId = hydrated ? routerId : null;
  const isNested = depth > 0;

  // The history backend. "browser" (the default, even when nested) participates
  // in `window.history`; "memory" runs an isolated in-memory stack.
  const useMemory = history === "memory";

  // A stable per-Router id. The browser driver namespaces its `history.state`
  // under this key so multiple browser Routers on one page don't clobber each
  // other's frame or mis-handle each other's popstate.
  //
  // A NESTED Router derives the key from its OWNING chain — the parent Router's
  // key plus its enclosing screen's history-entry id — instead of useId: both
  // halves are restored verbatim across traversals (the root's useId is
  // hydration-stable; entry ids ride the browser frames), so a remounted Router
  // reads the frames its previous incarnation wrote. useId's client counter
  // changes on every remount, which orphaned those frames — after a rapid
  // back-across-the-boundary-then-forward, the reborn Router classified every
  // traversal as foreign and the URL walked away from the screen. The parent
  // key half matters because entry ids are only unique WITHIN one Router —
  // every stack's first entry is "root", so two nesting LEVELS both sitting on
  // their root entries would otherwise share one key, and the scope-persistence
  // registry would hand the inner Router the outer Router's stores. The root
  // Router keeps bare useId (a root remount is an app teardown, not a
  // traversal).
  const reactId = useId();
  const parentScreen = useContext(ScreenContext);
  // The parent Router's bundle (also read below for the hosted-adoption path).
  const parentStores = useContext(StoreContext);
  // While the page hydrates, the enclosing screen still renders as "root" and is
  // renamed one commit later, in place. This Router's driver, scope and zone are
  // created once, here, so they take the id the screen is about to have. None of
  // them reaches the markup, so the server's render still matches.
  const parentEntryId = parentScreen.pendingIdentity?.id ?? parentScreen.id;
  const routerKey =
    isNested && parentEntryId ? `_F_${parentStores?.routerKey ?? ""}${parentEntryId}_` : reactId;

  // When the layout marks a content region with <Slot>, the routes live inside
  // it and the rest of `children` is persistent chrome (rendered as-is, with the
  // Slot rendering the screen stack at its position). Without a Slot, `children`
  // are the routes and the Router renders the full-viewport stack itself.
  const slotRoutes = findSlotRoutes(children);
  const hasSlot = slotRoutes !== null;

  // The route patterns this Router declares. Read in RENDER (not just in the
  // store initializer, as before) because the scope node publishes them for
  // cross-Router target resolution: "does the Router you named actually own
  // this path?". Non-<Route> children are skipped — without a <Slot> they are
  // indistinguishable from routes, and a pathless child would otherwise reach
  // path-to-regexp as `undefined`.
  const routeChildren =
    slotRoutes ?? (Children.toArray(children).filter(isValidElement) as ReactElement<RouteProps>[]);

  // NO SLOT, AND SOMETHING HERE IS NOT A ROUTE.
  //
  // Without a Slot the children ARE the routes, so a header, a provider or a
  // devtools element beside them is skipped silently: it renders, it just is
  // not a screen and does not stop the Router treating the rest as the whole
  // stack. The docs state the remedy ("If a Router has children that are not
  // Routes ... wrap the routes in a Slot so flemo can tell screens from the
  // surrounding layout") and nothing said when it was needed. Reported in
  // render, which is where the shape is known, and once per Router by the
  // message's own key.
  if (!hasSlot) {
    const strays = Children.toArray(children).filter(
      (child) => isValidElement(child) && child.type !== Route
    ).length;
    if (strays > 0) {
      devWarn(
        `This Router has ${strays} child${strays === 1 ? "" : "ren"} that ${
          strays === 1 ? "is" : "are"
        } not a <Route> and no <Slot> to separate them from the routes, so flemo cannot tell ` +
          "screens from layout. Wrap the routes in a <Slot> and leave headers, tab bars and other layout outside it."
      );
    }
  }
  const routePaths: Path[] = routeChildren.flatMap((child) =>
    child.props?.path ? ([child.props.path].flat() as Path[]) : []
  );

  // A <RouterScopeProvider> above the Router hosts the bundle so siblings outside the Router (an
  // inspector/devtools panel) can read it. Adopt it when present; otherwise own the bundle here.
  // Ignored when nested: a nested Router always owns its own (local) bundle.
  const hostedStores = isNested ? null : parentStores;
  const isHosted = hostedStores !== null;

  // One driver per Router, created eagerly for every browser Router so the seed
  // pathname is read THROUGH the driver (never window.location directly). A
  // custom factory (e.g. a locale-aware wrapper) then owns the whole URL surface.
  // Memory builds its driver in the store init (it needs the seeded root frame).
  const createBrowserDriver = createDriver ?? createBrowserHistoryDriver;
  const [browserDriver] = useState<HistoryDriver | null>(() =>
    useMemory ? null : createBrowserDriver(isHosted ? undefined : routerKey)
  );

  // Only a root browser Router reads the live browser location to seed its first
  // frame. A nested Router (browser or memory) and a memory root seed from
  // initPath: a nested browser rides the host's current entry rather than
  // reflecting the host's URL.
  const readsWindowLocation = !isNested && !useMemory && !isServer();
  // initPath may carry a query (a deep-linked step, e.g. /playground/1?code=x).
  // Split it so the route matches on the clean pathname while its params still
  // resolve from the search. A no-query initPath is unchanged.
  const location =
    readsWindowLocation && browserDriver ? browserDriver.readPathname() : initPath || "/";
  const queryIndex = location.indexOf("?");
  const pathname = (queryIndex >= 0 ? location.slice(0, queryIndex) : location) || "/";
  const search = readsWindowLocation
    ? window.location.search
    : queryIndex >= 0
      ? location.slice(queryIndex)
      : "";

  // AM I HYDRATING? React calls `getServerSnapshot` on the server AND on the
  // hydration render, and `getSnapshot` on every render after it, so this reads
  // true for exactly the one render that has to agree with the server HTML.
  // Nothing subscribes: the value flips because React re-renders past
  // hydration, not because a store changed.
  const hydrating = useSyncExternalStore(subscribeToNothing, notHydrating, isHydrating);
  // Captured with the scope, in the same render, so the effect below knows
  // whether the adoption it is responsible for was actually deferred.
  const [deferredAdoption] = useState(hydrating);

  // Create (or adopt) the request-scoped store bundle once per mount. The
  // seeding / driver / guard logic is @flemo/core's createRouterScope (because
  // the seed is the store's *initial* state, zustand hands it to React as the
  // SSR snapshot); this binding only resolves the route declarations from its
  // JSX children.
  const [stores] = useState<FlemoStores>(() =>
    createRouterScope({
      routePaths,
      pathname,
      search,
      defaultTransitionName,
      memory: useMemory,
      browserDriver,
      hostedScope: hostedStores,
      // The entry's identity comes from `history.state`, which the server
      // cannot see. Adopting it during a hydration render puts a generated id
      // where the server wrote "root", and React does not patch a mismatched
      // attribute — so it is taken one commit later instead (see the effect
      // below).
      deferEntryAdoption: hydrating,
      routerKey: isHosted ? undefined : routerKey,
      zoneEntryId: isNested && !isHosted ? parentEntryId || undefined : undefined,
      // A NESTED browser Router persists its scope across destroy/re-create,
      // keyed by its (entry-id-derived, re-entry-stable) router key: leaving
      // its zone with browser Back destroys the Router, but the zone's history
      // entries survive in the browser — traversing back into them must resume
      // the same stack (animated pops), not reseed a blank one (silent adopts).
      persistKey: isNested && !useMemory && !isHosted ? routerKey : undefined
    })
  );

  // Keep the seeded default in sync if the prop changes across renders. Unlike
  // the scope node below, this one canNOT ride publishRouterConfig: `stores` is
  // public, so a consumer or a devtools panel may subscribe to the transition
  // store through React, and a store write notifies subscribers SYNCHRONOUSLY —
  // scheduling a re-render from inside an insertion effect is a path React
  // forbids outright ("useInsertionEffect must not schedule updates"). It
  // publishes in the layout phase instead, where scheduling is legal.
  //
  // Guarded on an actual change: zustand compares the partial by identity, so a
  // fresh object notifies every subscriber on EVERY commit even when the value
  // is identical.
  //
  // The residual is one commit of staleness for a descendant that navigates
  // from its own layout effect in the very commit the default changed — that
  // push plays the previous default. Cosmetic and self-healing, where the same
  // lag on the scope node threw.
  useIsomorphicLayoutEffect(() => {
    if (stores.transition.getState().defaultTransitionName === defaultTransitionName) return;
    stores.transition.setState({ defaultTransitionName });
  });

  // This Router's node in the scope CHAIN — the structure `useNavigate` walks
  // to resolve `router: "parent" | "root" | "<name>" | "nearest-owner"`.
  // StoreContext only ever exposes the nearest bundle, so without the chain a
  // nested Router's screens have no way to reach the Router above them.
  //
  // The node is created once and refreshed in place, so its identity is stable
  // for the Router's lifetime: adding this provider costs the tree exactly zero
  // extra re-renders (route lists and names change without notifying anyone —
  // every consumer reads the node at navigation time, not at render time).
  //
  // The refresh runs through publishRouterConfig (see its definition): never
  // in render, and earlier in the commit than any layout effect.
  const parentScope = useContext(RouterScopeContext);
  const [scope] = useState<RouterScopeNode>(() => ({
    name,
    stores,
    routePaths,
    strictRoutes,
    parent: parentScope,
    depth
  }));
  publishRouterConfig(() => {
    scope.name = name;
    scope.stores = stores;
    scope.routePaths = routePaths;
    scope.strictRoutes = strictRoutes;
    scope.parent = parentScope;
  });

  // Two Routers sharing a name in ONE chain make `router: "<name>"` ambiguous
  // (resolution silently takes the nearer one). Report it once per mount, in
  // an effect so it never fires during a discarded render.
  useEffect(() => {
    const duplicate = findDuplicateNamedAncestor(scope);
    if (!duplicate) return;
    devWarn(
      `duplicate <Router name="${scope.name}">: an enclosing <Router> already uses that name, ` +
        "so `router` targets resolve to the nearer one. Give each nested Router a unique name."
    );
  }, [scope, name]);

  // Router liveness for queued navigation tasks: a push/pop task can sit in
  // the shared queue behind an running transition and run after this Router
  // unmounted — it must abort rather than move the browser history for screens
  // that no longer exist. Set on every mount (strict-mode remounts and hosted
  // re-adoption included), cleared on unmount.
  // Liveness must flip SYNCHRONOUSLY at commit, before paint: the history sync
  // reads it to decide "animate (visible) vs apply instantly (offscreen)", and
  // a passive effect flushes AFTER the reveal paints — a traversal task running
  // in that window would see a VISIBLE zone as dead and swap its screen with no
  // transition (a user-visible skip, frequent under dev/strict effect cycling).
  // A layout effect closes the window: <Activity> mounts layout effects before
  // the reveal paints, so a visible zone always reads alive. (Server render
  // never runs layout effects; `alive` starts true from createRouterScope.)
  useIsomorphicLayoutEffect(() => {
    stores.life.alive = true;
    return () => {
      stores.life.alive = false;
    };
  }, [stores]);

  // Registers user-provided transitions/decorators with the global maps and
  // injects the compiled CSS keyframes into the document head. Runs in
  // useInsertionEffect so styles are committed before any screen paints.
  useTransitionStyles(transitions, decorators, partTransitions, morphTransitions);

  // flemo's AMBIENT machinery — GPU pipelines compiled ahead of the first
  // transition, oversized image decodes off the main thread where the platform
  // profile asks for it, and the compositor kept awake while the user is about
  // to navigate. All of it is framework-neutral and all of it is core's
  // (@runtime/flemoRuntime); this effect only decides that a mounted Router is
  // when an app wants it. Nested Routers share one runtime.
  useEffect(() => startFlemoRuntime(), []);

  // The deferred half of the adoption above, taken in the layout phase so it
  // lands before the entry is stamped below and before anything is painted.
  // A no-op unless this mount actually deferred it, and a no-op again once the
  // scope has navigated or already adopted (see adoptEntryIdentity).
  useIsomorphicLayoutEffect(() => {
    if (!deferredAdoption) return;
    adoptEntryIdentity(stores);
  }, [deferredAdoption, stores]);

  useEffect(() => {
    // Stamp this Router's identity onto the entry it mounted on: seed its keyed
    // frame and (nested) reflect the seed URL — fenced to its own zone so a
    // late-flushing effect never touches a foreign entry. All of that decision
    // logic is @flemo/core's seedRouterEntry; this effect only picks WHEN. A
    // memory Router never touches the browser history.
    if (useMemory || !browserDriver) return;
    seedRouterEntry({
      driver: browserDriver,
      routerKey: isHosted ? null : routerKey,
      nested: isNested && !isHosted,
      seedPathname: pathname,
      defaultTransitionName,
      rootParams: stores.history.getState().histories[0]?.params ?? {}
    });
  }, [
    useMemory,
    isHosted,
    isNested,
    routerKey,
    pathname,
    defaultTransitionName,
    stores.history,
    browserDriver
  ]);

  // With a <Slot>, render the layout as-is (the Slot renders the contained stack
  // at its position); without one, render the stack directly. `children` already
  // carries its own positioning in the Slot case, so the bare-children form is
  // the same for root (viewport-fixed) and nested (the region box wraps it).
  const stack = hasSlot ? children : <Renderer>{children}</Renderer>;

  // A browser Router (root OR nested) runs the popstate-to-navigation bridge over
  // its own keyed driver + guard. A memory Router runs none (its driver's
  // traversals are awaited inline by the controller).
  const content = (
    <RouterIdContext.Provider value={exposedRouterId}>
      <RouterDepthContext.Provider value={depth + 1}>
        <RouterScopeContext.Provider value={scope}>
          <StoreContext.Provider value={stores}>
            {/* EVERY Router mounts the sync, memory included. It is what turns a
                `driver.back()` into the store pop, and the swipe controller
                commits with exactly that call — synchronously, because the
                landing transition has to pick the screens up where the gesture left
                them. Route a memory commit through the navigation queue instead
                and it lands a third of a second later, after the settle has
                already put everything back, and the whole transition replays.
                The sync is driver-agnostic; `FlemoStores.memory` keeps this
                scope out of the two places it reads the BROWSER's live entry. */}
            <HistoryListener />
            {isNested ? (
              <ScreenViewportContext.Provider value={CONTAINED_VIEWPORT}>
                {stack}
              </ScreenViewportContext.Provider>
            ) : (
              stack
            )}
          </StoreContext.Provider>
        </RouterScopeContext.Provider>
      </RouterDepthContext.Provider>
    </RouterIdContext.Provider>
  );

  // A nested region contains its screens to a positioned box (the consumer sizes
  // it via className/style) and clips the slide overflow. Everything outside this
  // <Router> in the layout persists across its navigations. A root Router renders
  // no wrapper: its screens are fixed to the viewport.
  // The TRANSITION LAYER is rendered by the Router because only the Router knows
  // which box bounds its screens. It is absolute in both cases: a nested region
  // has the wrapper below, and a root Router inherits the app's own frame —
  // which is exactly what <Slot> does for the screens themselves.
  // The region is also its own stacking context. The layers carry a z-index
  // high enough to paint over every screen they stage above, and without one
  // that z-index competes with the page AROUND the region: a menu or sheet the
  // app lays over a live demo was painted under the demo's moving Morph. The
  // region already clips them to its box, so nothing in it is meant to paint
  // above what sits over that box.
  if (isNested) {
    return (
      <div
        className={className}
        style={{ position: "relative", overflow: "hidden", isolation: "isolate", ...style }}
      >
        {ownsLayers ? (
          // No host inherited, so this Router's outermost screen renders its own
          // (see ScreenMotion), inside this region and clipped with it.
          <LayerHostContext.Provider value={null}>{content}</LayerHostContext.Provider>
        ) : (
          content
        )}
        <MorphLayer stores={stores} />
        <PartLayer stores={stores} />
      </div>
    );
  }

  return (
    <>
      {content}
      <MorphLayer stores={stores} />
      <PartLayer stores={stores} />
    </>
  );
}

export default Router;
