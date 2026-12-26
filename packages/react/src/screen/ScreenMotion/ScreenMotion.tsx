import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent
} from "react";
import { createPortal, flushSync } from "react-dom";

import {
  animHoldKey,
  ACTIVE_ATTR,
  ANIM_HOLD_ATTR,
  blocksActivation,
  commitSharedBarHeight,
  completeAnimRelease,
  computeBarRiding,
  computeScreenFreeze,
  createScreenHold,
  createSwipeController,
  createMorphDragHandlers,
  createTransitionEngine,
  decoratorMap,
  eagerlyDecodeImages,
  enteringInitialStyle,
  findTransitionPartnerId,
  guardSwipeTouch,
  heldScreenLevel,
  isKeyboardVisible,
  isReadyForDrag,
  LAYER_HOST_ATTR,
  layerDimLevel,
  measuredBarMetadata,
  measureScreenSurface,
  nextBarMeasurement,
  observeBarHeight,
  OVERLAY_LEVEL,
  participatesInTransition,
  publishRideBox,
  readBarHeight,
  releaseAnimHold,
  reservedBarHeight,
  resolveContentSettle,
  resolvePartLayer,
  resolveSwipeOptions,
  resolveTransition,
  screenLevel,
  sharedBarKey,
  startAnimRelease,
  STATUS_ATTR,
  swipeTouchAction,
  TRANSITION_ATTR,
  type AnimHoldCoordinator,
  type ScreenHold
} from "@flemo/core";

import {
  LayerHostContext,
  LayerOwnerContext,
  useLayerHost,
  type LayerOwner
} from "@screen/LayerContext";
import getScopeAnimHoldCoordinator from "@screen/scopeAnimHoldCoordinator";

import type { ScreenProps } from "@screen/Screen";
import ScreenDecorator from "@screen/ScreenDecorator";

import { useScreenViewport } from "@screen/ScreenViewportContext";
import useScreen from "@screen/useScreen";

import useViewportScrollHeight from "@screen/useViewportScrollHeight";

import useHistoryStore from "@stores/useHistoryStore";
import useNavigateStore from "@stores/useNavigateStore";
import useScreenStore from "@stores/useScreenStore";
import useStores from "@stores/useStores";

import RouterIdContext from "../../RouterIdContext";

// This file asks and renders; it does not derive per-browser policy. Core's
// platform profile does, so core and the binding cannot disagree about it. That
// disagreement is not hypothetical: the settle gate's arming widened here while
// the flag enabling it stayed WebKit-only in core, and Android ran ungated for
// two release rounds.

/**
 * The moving container `Screen` renders: the screen box, its bars, and every
 * `data-flemo-*` attribute the compiled stylesheet selects on.
 *
 * `Screen` composes this with `ScreenFreeze`, so an app renders `Screen` and
 * not this. Reach for it directly only when replacing the freeze policy.
 */
function ScreenMotion({
  children,
  statusBarHeight,
  statusBarColor,
  systemNavigationBarHeight,
  systemNavigationBarColor,
  sharedTopBar,
  sharedTopBarId,
  sharedBottomBar,
  sharedBottomBarId,
  topBar,
  bottomBar,
  hideStatusBar,
  hideSystemNavigationBar,
  backgroundColor = "white",
  contentScrollable = true,
  paintHidden = false,
  ...props
}: ScreenProps) {
  const { id, isActive, isRoot, isPrev, zIndex, transitionName, prevTransitionName } = useScreen();

  // A root <Router> renders screens fixed to the viewport; a nested <Router>
  // (a transition region inside a persistent layout) contains them, so the
  // screen container and its viewport-level chrome anchor to the region via
  // `position: absolute` instead.
  const { contained } = useScreenViewport();
  const screenPosition = contained ? "absolute" : "fixed";

  const stores = useStores();
  // The owning Router's boundary marker (see RouterIdContext) — stamped on
  // the screen and both shared bars so the engine can scope choreography
  // participants to this Router's transition.
  const routerId = useContext(RouterIdContext);

  const index = useHistoryStore((state) => state.index);
  const histories = useHistoryStore((state) => state.histories);

  // A RESTING screen deeper in the stack pins its status subscription to a
  // constant, so the store's transitional flips never re-render it. Role
  // changes (a pop making this screen top again) arrive through the history
  // subscription above, which re-renders and re-evaluates the pin.
  const isTopOrTopPrev = participatesInTransition({ isActive, zIndex, index });
  const status = useNavigateStore((state) => (isTopOrTopPrev ? state.status : "COMPLETED"));
  const dragStatus = useScreenStore((state) => state.dragStatus);
  const replaceTransitionStatus = useScreenStore((state) => state.replaceTransitionStatus);
  const setDragStatus = stores.screen.getState().setDragStatus;
  const setReplaceTransitionStatus = stores.screen.getState().setReplaceTransitionStatus;

  // The partner screen this one would hand its shared bars to. Subscribe to JUST
  // that entry so bar-riding recomputes when the partner registers/unregisters
  // its bars, without re-rendering on unrelated screens' bars.
  const partnerId = findTransitionPartnerId({ isActive, index, histories });
  const partnerBars = useScreenStore((state) =>
    partnerId ? state.sharedBars[partnerId] : undefined
  );
  const partnerBarMetadata = useScreenStore((state) =>
    partnerId ? state.sharedBarMetadata[partnerId] : undefined
  );
  // The partner's scope surface: a prev screen entering on pop parks at its
  // destination during the hold ONLY when the screen covering it (its partner,
  // the current top) has an opaque background — otherwise the park would shine
  // through and the paused hold is kept.
  const partnerSurface = useScreenStore((state) =>
    partnerId ? state.screenSurfaces[partnerId] : undefined
  );

  // Framework-neutral lifecycle engine, stable for this screen's lifetime.
  // It owns when the navigation task resolves and the COMPLETED cleanup; the
  // store callbacks below are stable for this router scope.
  const engineRef = useRef<ReturnType<typeof createTransitionEngine> | null>(null);
  if (!engineRef.current) {
    engineRef.current = createTransitionEngine({
      getTransitionTaskId: () => stores.navigate.getState().transitionTaskId,
      setDragStatus,
      setReplaceTransitionStatus
    });
  }
  const engine = engineRef.current;

  // The pop pair-release barrier for THIS Router scope, resolved once per screen
  // and shared across every screen in the scope (keyed by the scope's navigate
  // store — see getScopeAnimHoldCoordinator). Read like engineRef above: a
  // stable per-scope object looked up during the first render.
  const coordinatorRef = useRef<AnimHoldCoordinator | null>(null);
  if (!coordinatorRef.current) {
    coordinatorRef.current = getScopeAnimHoldCoordinator(stores.navigate);
  }

  // Quiet during render: this Router may not have registered its transitions
  // yet (see resolveTransition). The effect below asks again after the commit.
  const currentTransition = resolveTransition(transitionName, { quiet: true });
  const { initial, decoratorName } = currentTransition;
  useEffect(() => {
    resolveTransition(transitionName);
  }, [transitionName]);
  // Through the resolver, because a transition may declare its swipe either
  // way (see resolveSwipeOptions): reading `swipeDirection` directly would
  // miss every transition written as `swipe: { direction }`.
  const swipeDirection = resolveSwipeOptions(currentTransition)?.direction;
  const decorator = decoratorMap.get(decoratorName!);

  const { viewportScrollHeight } = useViewportScrollHeight();

  const keyboardVisible = isKeyboardVisible(viewportScrollHeight);

  // The <Layer> host. State rather than a ref because a portal can only render
  // once its target exists, and a ref would hold the element without ever
  // telling the children it arrived.
  const [layerHost, setLayerHost] = useState<HTMLDivElement | null>(null);
  // Only the OUTERMOST screen renders one; every screen nested inside it
  // inherits this. An overlay has to clear the chrome of every screen above
  // its own, and chrome an ancestor declared sits outside that ancestor's
  // scope — so a host in a nested container is already one box too deep. What
  // nesting must NOT cost is ownership, and that is the owner context below,
  // which every screen overwrites for its own children.
  const inheritedLayerHost = useLayerHost();
  const layerHostTarget = inheritedLayerHost ?? layerHost;
  // Whether this screen currently HAS an escaped overlay. The dim has to
  // follow one out (see below), and a dim rendered unconditionally would paint
  // over the shared bars on every transition whether an overlay exists or not.
  const layerSlotsRef = useRef<Set<HTMLElement>>(new Set());
  const [hasLayerSlot, setHasLayerSlot] = useState(false);
  // Whether this screen's dim is rendered out in the layer host rather than in
  // its own container. Exactly one of the two, never both (see the note beside
  // the render).
  const decoratorGoesOut = hasLayerSlot;
  const registerSlot = useCallback((element: HTMLElement | null) => {
    const slots = layerSlotsRef.current;
    if (element) slots.add(element);
    else slots.clear();
    setHasLayerSlot(slots.size > 0);
  }, []);

  const hasSharedTopBar = !!sharedTopBar;
  const hasSharedBottomBar = !!sharedBottomBar;
  // Memoized because the registration effect below depends on them: a new object
  // per render would unregister and register the bars on every render.
  const topBarIdentity = useMemo(
    () => (hasSharedTopBar ? { id: sharedTopBarId } : undefined),
    [hasSharedTopBar, sharedTopBarId]
  );
  const bottomBarIdentity = useMemo(
    () => (hasSharedBottomBar ? { id: sharedBottomBarId } : undefined),
    [hasSharedBottomBar, sharedBottomBarId]
  );
  const topBarKey = sharedBarKey(topBarIdentity);
  const bottomBarKey = sharedBarKey(bottomBarIdentity);

  const [topBarMeasurement, setTopBarMeasurement] = useState({
    key: topBarKey,
    height: 0
  });
  const [bottomBarMeasurement, setBottomBarMeasurement] = useState({
    key: bottomBarKey,
    height: 0
  });
  // Ref callbacks run in the mutation phase, before layout effects. Mirror the
  // latest positive measurement outside React state so the registration layout
  // effect can publish identity + height in its very first store write.
  const topBarMeasurementRef = useRef(topBarMeasurement);
  const bottomBarMeasurementRef = useRef(bottomBarMeasurement);

  const sharedTopBarHeight = reservedBarHeight(
    topBarIdentity,
    topBarMeasurement,
    partnerBarMetadata?.topBar
  );
  const sharedBottomBarHeight = reservedBarHeight(
    bottomBarIdentity,
    bottomBarMeasurement,
    partnerBarMetadata?.bottomBar
  );

  const screenRef = useRef<HTMLDivElement | null>(null);
  const scopeRef = useRef<HTMLDivElement | null>(null);
  const decoratorRef = useRef<HTMLDivElement | null>(null);
  const sharedTopBarSpacerRef = useRef<HTMLDivElement | null>(null);
  const sharedBottomBarSpacerRef = useRef<HTMLDivElement | null>(null);
  const sharedTopBarRef = useRef<HTMLDivElement | null>(null);
  const sharedBottomBarRef = useRef<HTMLDivElement | null>(null);

  const commitTopBarHeight = useCallback(
    (height: number) =>
      commitSharedBarHeight({
        store: stores.screen,
        screenId: id,
        position: "topBar",
        key: topBarKey,
        height,
        spacer: sharedTopBarSpacerRef.current,
        record: (measurement) => {
          topBarMeasurementRef.current = measurement;
          setTopBarMeasurement((current) => nextBarMeasurement(current, measurement));
        }
      }),
    [id, stores.screen, topBarKey]
  );

  const commitBottomBarHeight = useCallback(
    (height: number) =>
      commitSharedBarHeight({
        store: stores.screen,
        screenId: id,
        position: "bottomBar",
        key: bottomBarKey,
        height,
        spacer: sharedBottomBarSpacerRef.current,
        record: (measurement) => {
          bottomBarMeasurementRef.current = measurement;
          setBottomBarMeasurement((current) => nextBarMeasurement(current, measurement));
        }
      }),
    [bottomBarKey, id, stores.screen]
  );

  const attachSharedTopBar = useCallback(
    (element: HTMLDivElement | null) => {
      sharedTopBarRef.current = element;
      // The same measure observeBarHeight follows (see readBarHeight): a
      // rounded first reading is a reservation that changes size later.
      if (element) commitTopBarHeight(readBarHeight(element));
    },
    [commitTopBarHeight]
  );

  const attachSharedBottomBar = useCallback(
    (element: HTMLDivElement | null) => {
      sharedBottomBarRef.current = element;
      if (element) commitBottomBarHeight(readBarHeight(element));
    },
    [commitBottomBarHeight]
  );

  // Framework-neutral swipe-back controller, stable for this screen's lifetime.
  // It holds the gesture state and drives the transition/decorator swipe
  // callbacks. Live render values it needs are mirrored into `swipeEnvRef`
  // each render (a "latest ref"), so the controller's stable getters always
  // read current state; element refs are read live via `.current`.
  const swipeEnvRef = useRef({
    transition: currentTransition,
    decorator,
    hasSharedTopBar: !!sharedTopBar,
    hasSharedBottomBar: !!sharedBottomBar,
    sharedTopBarId,
    sharedBottomBarId,
    viewportScrollHeight,
    isRoot,
    isActive,
    status,
    dragStatus,
    index
  });
  swipeEnvRef.current = {
    transition: currentTransition,
    decorator,
    hasSharedTopBar: !!sharedTopBar,
    hasSharedBottomBar: !!sharedBottomBar,
    sharedTopBarId,
    sharedBottomBarId,
    viewportScrollHeight,
    isRoot,
    isActive,
    status,
    dragStatus,
    index
  };

  // Read live: the gesture outlives the render it started in.
  const getLivePartnerId = () =>
    findTransitionPartnerId({
      isActive: swipeEnvRef.current.isActive,
      index: swipeEnvRef.current.index,
      histories: stores.history.getState().histories
    });

  const swipeControllerRef = useRef<ReturnType<typeof createSwipeController> | null>(null);
  if (!swipeControllerRef.current) {
    swipeControllerRef.current = createSwipeController({
      getTransition: () => swipeEnvRef.current.transition,
      getDecorator: () => swipeEnvRef.current.decorator,
      getElements: () => ({
        scope: scopeRef.current,
        screenContainer: screenRef.current,
        decorator: decoratorRef.current,
        sharedTopBar: sharedTopBarRef.current,
        sharedBottomBar: sharedBottomBarRef.current
      }),
      hasSharedTopBar: () => swipeEnvRef.current.hasSharedTopBar,
      hasSharedBottomBar: () => swipeEnvRef.current.hasSharedBottomBar,
      // Resolved from this Router's scope, exactly as the transition path does: the
      // layer is the Router's, and a screen holds no ref to it.
      getPartLayer: () => resolvePartLayer(stores.navigate),
      getSharedTopBarId: () => swipeEnvRef.current.sharedTopBarId,
      getSharedBottomBarId: () => swipeEnvRef.current.sharedBottomBarId,
      getViewportScrollHeight: () => swipeEnvRef.current.viewportScrollHeight,
      isReadyForDrag: () => isReadyForDrag(swipeEnvRef.current),
      getPartnerBars: () => {
        const partnerId = getLivePartnerId();
        return partnerId ? stores.screen.getState().sharedBars[partnerId] : undefined;
      },
      getPartnerBarMetadata: () => {
        const partnerId = getLivePartnerId();
        return partnerId ? stores.screen.getState().sharedBarMetadata[partnerId] : undefined;
      },
      setDragStatus,
      // The ROUTER's own back, not the browser's — `window.history` under a
      // memory Router belongs to the page AROUND it, so committing there used
      // to navigate the whole document away instead of popping the stack the
      // gesture was dragging. Every scope mounts the history sync, so this one
      // call is the commit on both backends, and it lands SYNCHRONOUSLY: the
      // code below depends on the landing transition already existing.
      back: () => stores.driver.back(),
      ...createMorphDragHandlers(stores.navigate)
    });
  }
  const swipeController = swipeControllerRef.current;

  const handlePointerDown = (event: ReactPointerEvent) =>
    swipeController.pointerDown(event.nativeEvent);
  const handlePointerMove = (event: ReactPointerEvent) =>
    swipeController.pointerMove(event.nativeEvent);
  const handlePointerUp = (event: ReactPointerEvent) =>
    swipeController.pointerUp(event.nativeEvent);
  const handlePointerCancel = (event: ReactPointerEvent) =>
    swipeController.pointerCancel(event.nativeEvent);
  // Capture released without the gesture ending: the element went out from
  // under it. WebKit does not follow that with a pointerup or a pointercancel,
  // so this is the only notice the controller gets.
  const handleLostPointerCapture = (event: ReactPointerEvent) =>
    swipeController.lostPointerCapture(event.nativeEvent);
  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (blocksActivation(status)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  // Warm the image-decode cache every time this screen becomes live. Activity
  // unmounts a frozen screen's effects and remounts them on unfreeze, so a
  // mount effect fires exactly at every unfreeze — including a SWIPE reveal,
  // which no hold can cover (the finger drives the motion). Near-free when the
  // decoded data is still cached; on first mount images are not complete yet
  // and are skipped.
  useEffect(() => {
    eagerlyDecodeImages(scopeRef.current);
  }, []);

  useEffect(() => {
    const scope = scopeRef.current;
    if (!scope) return undefined;
    return guardSwipeTouch(scope, swipeController);
  }, [swipeController]);

  // Ref attachment has already measured any laid-out bar. Register that local
  // height together with its identity so the first store notification is never
  // an intermediate height-less entry. Activity hidden mode disconnects this
  // effect (and its cleanup removes the registry entry); on unfreeze the refs /
  // state survive and this same registration restores the complete metadata.
  // The following observer effect is then only an idempotent initial check plus
  // the long-lived dynamic resize channel.
  useLayoutEffect(() => {
    const { registerSharedBars, unregisterSharedBars } = stores.screen.getState();
    registerSharedBars(
      id,
      {
        topBar: hasSharedTopBar,
        bottomBar: hasSharedBottomBar
      },
      {
        topBar: measuredBarMetadata(topBarIdentity, topBarMeasurementRef.current),
        bottomBar: measuredBarMetadata(bottomBarIdentity, bottomBarMeasurementRef.current)
      }
    );
    return () => unregisterSharedBars(id);
  }, [bottomBarIdentity, hasSharedBottomBar, hasSharedTopBar, id, stores.screen, topBarIdentity]);

  // Bar-height tracking (incl. the ignore-0-while-frozen WebKit gotcha) lives
  // in @flemo/core's observeBarHeight. The commit callbacks also update the
  // spacer directly so the reservation and real bar cannot paint out of sync.
  //
  // Keyed on WHETHER there is a bar, never on the bar node. What gets observed
  // is flemo's own `[data-flemo-bar]` wrapper below, and the consumer's node
  // only ever renders INSIDE it — so that wrapper's identity changes exactly
  // when `hasSharedTopBar` flips, and nothing else can change it. The node,
  // meanwhile, is a fresh element on every consumer render (that is what
  // `sharedTopBar={<TabBar />}` is), and keying on it re-ran this effect once
  // per consumer render: disconnect the observer, read `offsetHeight` (a
  // forced layout, in a layout effect, so pre-paint), observe again, and take
  // the new observer's initial callback. A screen that re-renders during a
  // transition — a data refetch storm on arrival is measured at dozens of commits
  // — paid all of that on the frames the motion is watched.
  useLayoutEffect(() => {
    const element = sharedTopBarRef.current;
    if (!element) return undefined;
    return observeBarHeight(element, commitTopBarHeight);
  }, [commitTopBarHeight, hasSharedTopBar]);

  useLayoutEffect(() => {
    const element = sharedBottomBarRef.current;
    if (!element) return undefined;
    return observeBarHeight(element, commitBottomBarHeight);
  }, [commitBottomBarHeight, hasSharedBottomBar]);

  // The other direction of the same measurement: the bars need to know how tall
  // the SCREEN is, because a ride-along runs the screen's keyframes on the bar's
  // own box and a percentage offset resolves against whichever box it lands on
  // (rideOffset.ts). Published on screenRef, which the bars inherit from, and
  // only while there IS a bar — presence-keyed for the same reason the height
  // observers above are, so a screen with no shared chrome carries no observer.
  useLayoutEffect(() => {
    const element = screenRef.current;
    if (!element) return undefined;
    if (!hasSharedTopBar && !hasSharedBottomBar) return undefined;
    return publishRideBox(element);
  }, [hasSharedBottomBar, hasSharedTopBar]);

  // Register this screen's scope surface (is its background opaque?) so the
  // screen beneath can decide between the destination park and the paused hold.
  // The `status` dep re-measures it pre-paint on every status flip; this runs
  // on live screens only, and the covering screen during any transition is live.
  useLayoutEffect(() => {
    const scope = scopeRef.current;
    if (!scope) return undefined;
    const { registerScreenSurface, unregisterScreenSurface } = stores.screen.getState();
    registerScreenSurface(id, measureScreenSurface(scope));
    return () => unregisterScreenSurface(id);
  }, [id, backgroundColor, status, stores.screen]);

  // Shared bars render outside the animated scope (siblings inside screenRef),
  // so any transition the scope runs has no inherent effect on the bar. When
  // the partner screen owns the same bar, this is exactly what we want: the
  // bar appears to hand over seamlessly while screens animate underneath.
  // When the partner does NOT own the bar, the bar must ride along.
  //
  // Two paths handle ride-along:
  //
  // 1. CSS-driven transitions (push / pop / replace). The compiled rule emits
  //    a sibling selector that targets `[data-flemo-bar][...riding="true"]`
  //    with the same `@keyframes` the screen uses. `data-flemo-bar-riding` is
  //    computed here in RENDER and set on the bar below, in the SAME commit as
  //    the bar's `data-flemo-bar-status`. The compiled rule keys on both, so
  //    rendering them together guarantees one paint — a bar can't carry the
  //    POPPING status without its riding flag for a frame (which an imperative
  //    effect write could, landing late on a genuine browser-back where React
  //    reconnects the unfrozen subtree's effects as follow-up work).
  // 2. Swipe drag. Handled synchronously inside the core swipe controller,
  //    which mirrors every `animate(currentScreen, ...)` call to the riding
  //    bars in the SAME JS tick. No rAF loop, no `getComputedStyle` reads.
  //    The bars and the screen commit in the same paint pass.
  const { app: rideTopBar, nav: rideBottomBar } = computeBarRiding({
    status,
    isTopOrTopPrev,
    hasTopBar: hasSharedTopBar,
    hasNavBar: hasSharedBottomBar,
    topBarId: sharedTopBarId,
    bottomBarId: sharedBottomBarId,
    partnerBars,
    partnerMetadata: partnerBarMetadata
  });

  // Anchor the transition START to the first PAINTED frame. iOS WebKit anchors
  // a CSS animation's timeline when the style change commits; when the entering
  // screen's first frame is expensive (layout + raster of a heavy subtree on a
  // mobile GPU, ~50ms on an iPhone), the timeline keeps running while nothing
  // new is presented, so the opening of the transition is simply never
  // displayed — measured on device as `animation.currentTime` already 25-50ms
  // ahead on the second frame and `animationend` firing ~50ms early relative
  // to first paint. A 200ms transition visibly loses its first quarter and
  // reads as abbreviated. Hold every freshly started transition animation
  // paused for the screen's first two frames (the compiled hold rule pins
  // `animation-play-state`; `fill: both` keeps the keyframe's `from` value
  // applied while paused, so the heavy raster happens AT the initial state),
  // then release: the full duration now plays against already-rasterized
  // layers. The decision (`animHoldKey`) and release scheduling (the
  // double-rAF + decode readiness gate, and the pop pair barrier that releases
  // both screens together — see createAnimHoldCoordinator) live in @flemo/core
  // so other bindings anchor identically; this binding's own part is flipping
  // the flag ON in the SAME render that changes the status attribute — computed
  // in render, not an effect — so an Activity-unfrozen screen (whose effects
  // reconnect as follow-up work) still holds from its very first frame.
  const holdKey = animHoldKey({ status, isTopOrTopPrev, transitionName });

  // This screen's freeze state, recomputed from the SAME framework-neutral
  // predicate Screen.tsx feeds <ScreenFreeze> (computeScreenFreeze). Tracked
  // here only so the anim-hold can tell whether the screen is WAKING from a
  // freeze for this transition.
  const isFrozen = computeScreenFreeze({
    isActive,
    isPrev,
    zIndex,
    index,
    status,
    dragStatus,
    replaceTransitionStatus
  });

  const screenHoldRef = useRef<ScreenHold | null>(null);
  if (!screenHoldRef.current) screenHoldRef.current = createScreenHold({ holdKey, isFrozen });
  const screenHold = screenHoldRef.current;

  const [animRelease, setAnimRelease] = useState(() => startAnimRelease(holdKey));
  const {
    release,
    held: animHold,
    attribute: holdAttr,
    parkHead,
    mounting
  } = screenHold.render({
    holdKey,
    release: animRelease,
    isFrozen,
    isActive,
    status,
    partnerOpaque: partnerSurface?.opaqueBackground === true
  });
  // Render-phase adjustment: React re-runs this component with the new state
  // before committing.
  if (release !== animRelease) setAnimRelease(release);

  // NOTE (shell-first, removed): a release-gated children mount (screen shell in
  // the first commit, consumer `children` one commit after the hold release) was
  // shipped and REVERTED here. It protected the rare atomic-heavy entrant, but
  // deferring unconditionally made every LIGHT screen enter as a blank shell
  // with its content popping in after the transition started — on real apps
  // (dark background + instant content) that reads as flicker/double-render.
  // Children mount synchronously with the screen again; the anim-hold anchors
  // the motion to their painted first frame, and a long mount block delays the
  // start instead of losing the window (the transition gate re-arms until the
  // hold releases — see TaskManager.armBackstop / setMotionAnchoredTaskId).

  // What a <Layer> slot needs to keep being this screen while sitting outside
  // it. Every value here is one the slot cannot get by being where it is: it
  // is a sibling of no scope it belongs to, in a container that may not even
  // be this screen's, so its stack position, its paint state and the transition it
  // is part of all have to be handed over. See LayerContext.
  const layerOwner: LayerOwner = {
    zIndex,
    paintHidden,
    transitionName,
    status,
    isActive,
    animHold: holdAttr,
    rendersHost: !inheritedLayerHost,
    screenId: id,
    registerSlot
  };

  // Drive the navigation-task lifecycle through the framework-neutral engine.
  // It resolves the active screen's task on its animationend (or a microtask
  // for no-animation variants) and runs the COMPLETED cleanup on the scope,
  // decorator, and shared bars. `useLayoutEffect` so the listener attaches and
  // the cleanup runs pre-paint, before the first animation frame.
  useLayoutEffect(
    () =>
      engine.driveScreenLifecycle({
        getElements: () => ({
          scope: scopeRef.current,
          decorator: decoratorRef.current,
          bars: [sharedTopBarRef.current, sharedBottomBarRef.current],
          // Not the overlays themselves: a nested screen's <Layer> lives in an
          // ancestor's host, so which elements ride is a rule over the DOM
          // rather than a ref the binding holds (see core layerRiders.ts).
          screenContainer: screenRef.current,
          // Resolved from THIS Router's scope, not held as a ref: the layer is
          // rendered by the Router, one box for every screen in it, and a
          // screen has no ref to its sibling's element. Read live for the same
          // reason the refs above are.
          partLayer: resolvePartLayer(stores.navigate)
        }),
        transitionName,
        prevTransitionName,
        status,
        isActive,
        // The transition's motion starts exactly at hold release; the compiled
        // hold/park rules own every frame before it. Included in the deps so
        // the release re-runs this effect.
        animHoldReleased: !animHold
      }),
    [engine, status, isActive, prevTransitionName, transitionName, animHold, stores.navigate]
  );

  useEffect(() => {
    if (!animHold || holdKey === null) return undefined;
    const key = holdKey;
    // Join this screen's release to the scope's coordinator instead of releasing
    // it in isolation. For a POP the coordinator holds this screen paused until
    // its partner is also ready, so the pair starts on one clock (see
    // createAnimHoldCoordinator); for push/replace it delegates straight to
    // scheduleAnimHoldRelease, so their timing is unchanged. The release
    // callback and the decode-wait scope are exactly as before.
    //
    // The group key appends the transition task id so consecutive pops reusing
    // the same hold key can never blend into one group. Safe to read
    // imperatively: the controller sets the status and the task id in the same
    // synchronous block (see createNavigationController), so when this effect
    // observes the transition both participants read the same id.
    const transitionTaskId = stores.navigate.getState().transitionTaskId;
    const groupKey = transitionTaskId === null ? key : `${key}#${transitionTaskId}`;
    return coordinatorRef.current!.join(
      groupKey,
      () =>
        releaseAnimHold({
          elements: {
            scope: scopeRef.current,
            sharedTopBar: sharedTopBarRef.current,
            sharedBottomBar: sharedBottomBarRef.current,
            decorator: decoratorRef.current,
            container: screenRef.current
          },
          // Read via the latest-ref (not the render closure) so no stale value
          // and no extra effect dependency: currentTransition is a fresh object
          // each render, which as a dep would re-run this effect every render.
          transition: swipeEnvRef.current.transition,
          containerZIndex: screenLevel(zIndex),
          markReleased: () => screenHold.markReleased(key),
          reconcile: () => setAnimRelease((current) => completeAnimRelease(current, key)),
          commitSync: flushSync
        }),
      {
        scope: scopeRef.current,
        decodeWait: screenHold.needsDecodeWait(),
        contentSettle: resolveContentSettle({
          isActive,
          status,
          mounting
        })
      }
    );
  }, [
    animHold,
    holdKey,
    holdAttr,
    isActive,
    mounting,
    screenHold,
    status,
    stores.navigate,
    zIndex
  ]);

  const initialStyle = enteringInitialStyle({ initial, isActive, status, hold: holdAttr });

  return (
    <div
      ref={screenRef}
      onClickCapture={handleClickCapture}
      style={{
        position: screenPosition,
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        display: "flex",
        // COVERED means not painted, from the commit it is covered — the
        // release that also stops the paint can be seconds later (see
        // ScreenFreeze), and until then this screen is a window onto
        // everything under it for anything above that is not opaque. Paint is
        // the cheap half: no boxes are removed and nothing is unmounted, so
        // waking is a repaint rather than a re-layout.
        visibility: paintHidden ? "hidden" : undefined,
        zIndex: heldScreenLevel(zIndex, holdAttr),
        // A stacking context WITHOUT a containing block, which is the whole
        // point: layout/paint containment and transforms would give both, and
        // the containing block is what trapped consumer bottom sheets inside a
        // nested Slot (#341). `isolation` confines what a screen stacks —
        // flemo's own dim and bars, and the consumer's own z-index — while a
        // `position: fixed` overlay still resolves against the viewport. It
        // reaches over the surrounding shared bars because this container
        // outranks them, not because it escaped the screen.
        isolation: "isolate",
        // Style containment scopes counters and quotes. It is not what keeps
        // the screen's stacking to itself; `isolation` above is.
        contain: "style",
        flexDirection: "column",
        boxSizing: "border-box",
        overscrollBehavior: "contain"
      }}
    >
      <div
        ref={scopeRef}
        {...props}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handleLostPointerCapture}
        data-flemo-screen={id}
        data-flemo-router={routerId ?? undefined}
        data-flemo-transition={transitionName}
        data-flemo-status={status}
        data-flemo-active={isActive ? "true" : "false"}
        data-flemo-anim-hold={holdAttr}
        data-flemo-park-head={parkHead ? "true" : undefined}
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          backgroundColor,
          overflowY: contentScrollable ? undefined : "auto",
          touchAction: swipeTouchAction(swipeDirection),
          // preraster: promote the CONTENT layer from the hold onward so the
          // tiles the outer near-zero-opacity forces WebKit to paint during
          // park-under rasterize into a composited backing store that SURVIVES
          // the release jump to the off-screen from-pose (an unpromoted layer
          // is discarded there and re-rasters on the slide — the reveal block).
          // Continuous with holdScopeLayer's own transition-time will-change, so
          // the one promoted layer spans hold → slide.
          // DEFAULT-ON for steady-60 desktop sessions (2026-08-18): Blink
          // culls the raster of the occluded park-under layer, so the push's
          // tiles rasterized MID-SLIDE — the live-judged "뚝뚝" chop (pop was
          // smooth: its returning layer is already rastered). The promotion
          // forces the backing store to fill DURING the hold instead, where
          // the settle gate's fast-frame requirement absorbs the cost.
          ...initialStyle,
          ...props.style
        }}
      >
        {!hideStatusBar && statusBarHeight && (
          <div style={{ minHeight: statusBarHeight }}>
            <div
              style={{
                position: screenPosition,
                top: 0,
                width: "100%",
                minHeight: statusBarHeight,
                backgroundColor: statusBarColor
              }}
            />
          </div>
        )}
        {sharedTopBar && (
          <div
            ref={sharedTopBarSpacerRef}
            data-flemo-bar-spacer="app"
            style={{
              width: "100%",
              minHeight: sharedTopBarHeight
            }}
          />
        )}
        {topBar}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flexGrow: 1,
            // No compositing-layer promotion here by default. The translateZ(0)
            // content isolation (#117 → #127) targeted a WebKit stall whose real
            // root cause turned out to be the animation-start anchoring, fixed
            // by data-flemo-anim-hold: with the anchor in place, isolated and
            // non-isolated runs measure identical across desktop WebKit, the
            // iOS simulator, and Chrome frame telemetry. Dropping the transform
            // also stops this box from being a containing block, so a consumer
            // `position: fixed` overlay works inside the content without any
            // escape hatch (the former <Layer>).
            overflowY: contentScrollable ? "auto" : undefined
          }}
        >
          <LayerHostContext.Provider value={layerHostTarget}>
            <LayerOwnerContext.Provider value={layerOwner}>{children}</LayerOwnerContext.Provider>
          </LayerHostContext.Provider>
        </div>
        {bottomBar}
        {sharedBottomBar && (
          <div
            ref={sharedBottomBarSpacerRef}
            data-flemo-bar-spacer="nav"
            style={{
              display: keyboardVisible ? "none" : undefined,
              width: "100%",
              minHeight: sharedBottomBarHeight
            }}
          />
        )}
        {!hideSystemNavigationBar && systemNavigationBarHeight && (
          <div
            style={{
              display: keyboardVisible ? "none" : undefined,
              minHeight: systemNavigationBarHeight
            }}
          >
            <div
              style={{
                position: screenPosition,
                bottom: 0,
                width: "100%",
                minHeight: systemNavigationBarHeight,
                backgroundColor: systemNavigationBarColor
              }}
            />
          </div>
        )}
      </div>
      {sharedTopBar && (
        <div
          ref={attachSharedTopBar}
          data-flemo-bar="app"
          data-flemo-bar-id={sharedTopBarId}
          data-flemo-bar-id-type={sharedTopBarId === undefined ? undefined : typeof sharedTopBarId}
          data-flemo-router={routerId ?? undefined}
          data-flemo-bar-transition={transitionName}
          data-flemo-bar-status={status}
          data-flemo-bar-active={isActive ? "true" : "false"}
          data-flemo-bar-riding={rideTopBar ? "true" : "false"}
          data-flemo-anim-hold={holdAttr}
          style={{
            position: screenPosition,
            top: !hideStatusBar ? statusBarHeight : 0,
            left: 0,
            width: "100%"
          }}
        >
          {sharedTopBar}
        </div>
      )}
      {sharedBottomBar && (
        <div
          ref={attachSharedBottomBar}
          data-flemo-bar="nav"
          data-flemo-bar-id={sharedBottomBarId}
          data-flemo-bar-id-type={
            sharedBottomBarId === undefined ? undefined : typeof sharedBottomBarId
          }
          data-flemo-router={routerId ?? undefined}
          data-flemo-bar-transition={transitionName}
          data-flemo-bar-status={status}
          data-flemo-bar-active={isActive ? "true" : "false"}
          data-flemo-bar-riding={rideBottomBar ? "true" : "false"}
          data-flemo-anim-hold={holdAttr}
          style={{
            display: keyboardVisible ? "none" : undefined,
            position: screenPosition,
            bottom: !hideSystemNavigationBar ? systemNavigationBarHeight : 0,
            left: 0,
            width: "100%"
          }}
        >
          {sharedBottomBar}
        </div>
      )}
      {/*
        ONE DIM, WHEREVER IT HAS TO LIVE.

        The copy below leaves the container so it can also cover what a <Layer>
        carried out — and the host it lands in is z-index 100000, above the
        container's own children, so it covers the screen as well. Rendering
        both then paints the dim TWICE: two 10% blacks compose to 19%, not 10%,
        and the decorator's own comment puts the native band at 0.07-0.10.
        Measured on a consumer's swipe back, both dims at 0.59: the glass read
        226/255 where one layer is 240.

        It is also two elements where every handle — the ref, an own-child
        query, a decorator hook's single argument — reaches one. So there is one
        element, and it is rendered where it is needed.
      */}
      {decorator && !decoratorGoesOut && (
        <ScreenDecorator ref={decoratorRef} data-flemo-anim-hold={holdAttr} />
      )}
      {/*
        THE DIM, FOLLOWED OUT.

        A screen's decorator sits in that screen's container and covers
        everything inside it. An overlay that left the container to clear the
        shared bars leaves the dim behind with everything else it left — and
        unlike the transform, nothing about paint order brings it back.
        Measured: an inline sheet is covered by the dim, the same sheet through
        <Layer> is not.

        That is not a shade of grey. A consumer writes this decorator with
        `createDecorator` and it can be anything, opaque included, so a screen
        disappearing under its own dim while its sheet floats untouched is a
        correctness hole rather than a cosmetic one.

        So the overlay carries the dim out, the same way it carries the screen's
        transition: one copy per owner, sitting immediately above that owner's own
        slots and below any screen above it (see layerDimLevel).
      */}
      {decorator && decoratorGoesOut && layerHostTarget
        ? createPortal(
            <ScreenDecorator
              ref={decoratorRef}
              data-flemo-anim-hold={holdAttr}
              style={{ zIndex: layerDimLevel(zIndex) }}
            />,
            layerHostTarget
          )
        : null}
      {/*
        The <Layer> host, rendered only by the OUTERMOST screen in a chain. It
        is a sibling of the scope, and that is the entire mechanism: a
        transform binds descendants, so the screen's motion cannot reach what
        is portaled here.

        Full-size and absolute so a consumer's absolutely positioned overlay
        has the region to resolve against, and `pointer-events: none` because
        an empty host that spans the screen would otherwise swallow every tap
        meant for the screen underneath. Slots hand the pointers back to their
        own children.

        It carries no containment and no promotion of its own — either would
        re-create the containing block the overlay left the screen to escape.
        It DOES ride this screen's transition, on the same attributes a shared bar
        uses, because when this screen moves everything it hosts has to move
        with it: an overlay opened in a nested screen belongs to the region
        this screen is, and a region that slides out from under its own sheet
        is the bug this pairing exists to prevent. A slot only adds its owner's
        transition on top when the owner is a DIFFERENT screen (see
        LayerOwner.rendersHost), so the two never double up.
      */}
      {!inheritedLayerHost && (
        <div
          ref={setLayerHost}
          {...{
            [LAYER_HOST_ATTR]: "",
            [TRANSITION_ATTR]: transitionName,
            [STATUS_ATTR]: status,
            [ACTIVE_ATTR]: isActive ? "true" : "false",
            [ANIM_HOLD_ATTR]: holdAttr
          }}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: OVERLAY_LEVEL
          }}
        />
      )}
    </div>
  );
}

export default ScreenMotion;
