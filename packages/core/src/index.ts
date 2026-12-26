// Core primitives
// `TaskManger` is the historical (misspelled) name — kept for compatibility;
// `TaskManager` is the same singleton under the correct spelling. New code
// should import `TaskManager`. The module itself now carries the correct
// spelling too: the file was the last place the typo survived, and a name
// nobody can grep for is a name that gets re-invented.
export { default as TaskManger, default as TaskManager } from "@core/TaskManager";

// History
export {
  default as createHistoryStore,
  type EntryIdentity,
  type History,
  type HistoryStore,
  type HistoryStoreApi
} from "@history/store";
export { default as seedInitialHistory } from "@history/seedInitialHistory";
export { default as currentPathname } from "@history/currentPathname";
export { default as ensureWindowHistoryState } from "@history/ensureWindowHistoryState";
export {
  default as resolveInitialLocation,
  type InitialLocation,
  type ResolveInitialLocationInput
} from "@history/resolveInitialLocation";
export { default as seedRouterEntry, type SeedRouterEntryInput } from "@history/seedRouterEntry";
export { default as stampRouterEntry, type StampRouterEntryInput } from "@history/stampRouterEntry";
export {
  default as createRouterDriver,
  usesMemoryHistory,
  type RouterDriverInput,
  type RouterHistoryMode
} from "@history/createRouterDriver";
export {
  default as createHistorySync,
  ensureScopeHistorySync,
  releaseScopeHistorySync,
  type HistorySyncDeps
} from "@history/createHistorySync";
export {
  default as createBrowserHistoryDriver,
  type HistoryDriver,
  type HistoryNavEvent
} from "@history/historyDriver";
export { default as createMemoryHistoryDriver } from "@history/memoryHistoryDriver";

// Navigation state
export {
  default as createNavigateStore,
  type NavigateStatus,
  type NavigateStore,
  type NavigateStoreApi
} from "@navigate/store";
export { default as pinRestingStatus } from "@navigate/pinRestingStatus";
export {
  markSelfInducedPop,
  consumeSelfInducedPop,
  selfInducedPopPending,
  createSelfPopGuard,
  type SelfPopGuard
} from "@navigate/selfPopGuard";
export {
  default as createNavigationController,
  type NavigationControllerDeps,
  type DistanceOptions,
  type NavigateOptions,
  type PopOptions
} from "@navigate/createNavigationController";
export {
  default as createStepController,
  readStepParams,
  appendParamsQuery,
  subscribeStepParamsRestore,
  type StepControllerDeps
} from "@navigate/createStepController";
export { default as buildStepPathname, type StepPathnameInput } from "@navigate/buildStepPathname";
export {
  isOutsideScreen,
  subscribeOutsideScreenStep,
  type OutsideScreenStepInput
} from "@navigate/outsideScreenStep";

// Router-scope store bundle (one per Router mount; adopted when hosted above).
export {
  default as createRouterScope,
  adoptEntryIdentity,
  type FlemoStores,
  type CreateRouterScopeInput
} from "@core/createRouterScope";
export { default as createHostedScope } from "@core/createHostedScope";
export {
  default as resolveRouterIdentity,
  type RouterIdentity,
  type RouterIdentityInput
} from "@core/resolveRouterIdentity";
export { findDuplicateNamedAncestor, type RouterScopeNode } from "@core/routerScopeChain";
export {
  default as resolveNavigationRouter,
  type NavigationRouterDiagnostic,
  type NavigationRouterResolution,
  type ResolveNavigationRouterInput,
  type RouterScopeKeyword,
  type RouterTarget
} from "@core/resolveNavigationRouter";
export {
  default as createRouterNavigator,
  type NavigationTargetOption,
  type RouterNavigator,
  type RouterNavigatorInput
} from "@core/createRouterNavigator";

// Screen-scoped transition-UI state (drag / replace status + shared-bar registry)
export {
  default as createScreenStore,
  type ScreenStore,
  type ScreenStoreApi,
  type SharedBarPresence,
  type SharedBarId,
  type SharedBarMetadata,
  type SharedBarsMetadata,
  type ScreenSurface
} from "@screen/store";
export {
  default as createScreenSelector,
  type ScreenSelection
} from "@screen/createScreenSelector";
export {
  default as computeScreenFreeze,
  computeScreenFreezeMode,
  type ScreenFreezeInput,
  type ScreenFreezeMode
} from "@screen/computeScreenFreeze";
export {
  scheduleFreeze,
  scheduleHide,
  settleFrozen,
  settleHidden,
  type ScheduleHideInput
} from "@screen/freezeSchedule";
export {
  participatesInTransition,
  findTransitionPartnerId,
  type TransitionParticipantInput,
  type TransitionPartnerInput
} from "@screen/transitionPartner";
export { default as blocksActivation } from "@screen/blocksActivation";
export { default as isReadyForDrag, type DragReadinessInput } from "@screen/isReadyForDrag";

// Transition primitives
export { default as createTransition } from "@transition/createTransition";
export { default as createRawTransition } from "@transition/createRawTransition";
export { transitionMap } from "@transition/transition";
export { default as resolveTransition } from "@transition/resolveTransition";
export {
  default as createTransitionStore,
  DEFAULT_TRANSITION_NAME,
  type TransitionStore,
  type TransitionStoreApi
} from "@transition/store";

// Decorator primitives
export { default as createDecorator } from "@transition/decorator/createDecorator";
export { default as createRawDecorator } from "@transition/decorator/createRawDecorator";
export { decoratorMap } from "@transition/decorator/decorator";
export { resolveDecoratorTiming } from "@transition/decorator/resolveDecoratorTiming";

// Bar-transition primitives (progress-driven, name-referenced bar-child animations)
export { default as createPartTransition } from "@transition/partTransition/createPartTransition";
export { default as createRawPartTransition } from "@transition/partTransition/createRawPartTransition";
export { partTransitionMap } from "@transition/partTransition/partTransition";

// Morph primitives (shared elements: one thing on two screens, under one
// `layoutId`). Authored exactly like every other flemo transition; the travel
// between the two rects is measured per transition and composed by the runtime.
export { default as createMorphTransition } from "@transition/morphTransition/createMorphTransition";
export { default as createRawMorphTransition } from "@transition/morphTransition/createRawMorphTransition";
export { morphTransitionMap } from "@transition/morphTransition/morphTransition";
export { DEFAULT_MORPH_TRANSITION_NAME } from "@transition/morphTransition/typing";

// THE MORPH RUNTIME. A binding registers an element and its `layoutId` before
// paint; everything else — pairing, geometry, keyframes, cleanup — happens
// here, off the DOM protocol, with no framework in sight. See @morph.
export { default as attachMorph, type AttachMorphOptions } from "@morph/attachMorph";
// The transition layer a scope stages its shared elements in. Published by the
// binding because only a Router knows which box bounds its screens.
export { registerMorphLayer } from "@morph/morphLayer";

// The PART LAYER: where a matched shared bar's <Part> elements are staged for a
// transition so the covered screen's copy is not painted under the other screen's
// opaque surface. Published by the binding for the same reason the transition layer
// is, and resolved by it too — the engine takes the box as a DOM node beside
// the scope and the bars, so nothing in it has to know about stores.
export { followDrag, setDecoratorFollower } from "@screen/decoratorFollower";
export { registerPartLayer, resolvePartLayer } from "@screen/partLayer";

// THE INTERACTIVE MORPH. A gesture stages its own transitions and moves them by
// hand — the shared element follows the finger instead of running a clock — and
// hands them back to the browser on release. A binding wires this to its swipe
// controller once; no transition has to author anything for its morphs to
// become draggable.
export { beginMorphSwipe, type MorphSwipe } from "@morph/morphSwipe";
export {
  default as createMorphDragHandlers,
  type MorphDragHandlers
} from "@morph/createMorphDragHandlers";

// Built-in presets
export { default as cupertino } from "@transition/cupertino";
export { default as material } from "@transition/material";
export { default as layout } from "@transition/layout";
export { default as none } from "@transition/none";
export { default as overlay } from "@transition/decorator/overlay";
export { default as shared } from "@transition/morphTransition/shared";
export { default as textMorph } from "@transition/morphTransition/text";
export { default as zoomMorph } from "@transition/morphTransition/zoom";

// Style compiler
export {
  compileTransitionStyles,
  animationName,
  variantHasAnimation,
  targetToDecls,
  collectAnimatedProperties,
  easingToCss,
  HEAD_ANIMATION_SUFFIXES,
  type CssDecl
} from "@transition/compileTransitionStyles";
export { default as applyTransitionStyles } from "@transition/applyTransitionStyles";
export { default as registerTransitionDefinitions } from "@transition/registerTransitionDefinitions";
export {
  default as enteringInitialStyle,
  type EnteringInitialStyleInput
} from "@transition/enteringInitialStyle";

// Imperative swipe driver (framework-agnostic DOM helper). Mutates inline
// styles during a drag; the runtime engine and custom transitions consume it.
export { default as animateInline, clearInlineAnimation } from "@transition/animateInline";

// Framework-neutral transition engine. Owns the navigation-task lifecycle and
// cleanup for a screen; bindings feed it plain DOM elements + state.
export { default as createTransitionEngine } from "@core/engine/createTransitionEngine";
export { governedCompiledActive } from "@platform/governedCompiled";
// THE AMBIENT RUNTIME: the machinery an app sits in so the FIRST navigation is
// not the one that pays for it — GPU pipelines compiled, oversized decodes off
// the main thread, the compositor awake while the user is about to move. A
// binding starts it per Router mount and releases on unmount; repeat calls
// share one runtime. See @runtime/flemoRuntime.
export { startFlemoRuntime } from "@runtime/flemoRuntime";

// THE PLATFORM PROFILE: every per-browser decision, resolved in one place.
// A binding asks for the profile and renders the answer; it never re-derives
// policy from the probes itself (see @platform/profile).
export {
  resolvePlatformProfile,
  type PlatformProfile,
  type PlatformProfileInput
} from "@platform/profile";
// The DOM protocol and the stacking contract, listed name by name in @dom/index.
export * from "@dom/index";
export {
  decoratorAttributes,
  layerHostAttributes,
  layerSlotAttributes,
  morphAttributes,
  morphOwnership,
  partAttributes,
  screenAttributes,
  sharedBarAttributes,
  sharedBarSpacerAttributes,
  type BindingAttributes,
  type DecoratorAttributesInput,
  type HeldTransitionAttributesInput,
  type LayerSlotAttributesInput,
  type MorphAttributesInput,
  type MorphOwnership,
  type MorphOwnershipInput,
  type PartAttributesInput,
  type ScreenAttributesInput,
  type SharedBarAttributesInput,
  type SharedBarSlot,
  type TransitionAttributesInput
} from "@screen/bindingAttributes";
export {
  default as resolveDecoratorPlacement,
  type DecoratorPlacement,
  type DecoratorPlacementInput
} from "@screen/resolveDecoratorPlacement";
export {
  default as resolveLayerHost,
  type LayerHostInput,
  type LayerHostResolution
} from "@screen/resolveLayerHost";
export {
  default as createLayerSlotRegistry,
  type LayerSlotRegistry
} from "@screen/createLayerSlotRegistry";
export {
  default as resolveElementOwner,
  type ElementOwner,
  type ElementOwnerInput
} from "@screen/resolveElementOwner";
export {
  default as resolveScreenLayout,
  type ScreenLayout,
  type ScreenLayoutInput
} from "@screen/resolveScreenLayout";
export {
  BROWSER_VIEWPORT,
  CONTAINED_VIEWPORT,
  isNestedRouter,
  NESTED_ROUTER_REGION_STYLE,
  resolveRouterViewport,
  SCREEN_REGION_STYLE,
  type ScreenViewport
} from "@screen/screenViewport";
export { TRANSITIONAL_STATUS_VALUES } from "@navigate/store";
export {
  SKIP_ANIMATION_ATTR,
  type TransitionEngine,
  type TransitionEngineDeps,
  type ScreenLifecycleInput
} from "@core/engine/types";
export { default as createSwipeController } from "@core/engine/createSwipeController";
export { default as guardSwipeTouch } from "@core/engine/guardSwipeTouch";
export {
  type SwipeController,
  type SwipeControllerConfig,
  type SwipeControllerElements,
  type SharedBarPresenceLike
} from "@core/engine/createSwipeController";
export {
  default as computeBarRiding,
  sharedBarsMatch,
  type BarRidingInput
} from "@screen/computeBarRiding";
export {
  animHoldKey,
  scheduleAnimHoldRelease,
  createAnimHoldCoordinator,
  eagerlyDecodeImages,
  ANIM_HOLD_RELEASE_BACKSTOP_MS,
  type AnimHoldInput,
  type AnimHoldCoordinator,
  type ContentSettleOptions
} from "@screen/animStartAnchor";
export {
  default as getScopeAnimHoldCoordinator,
  animHoldGroupKey
} from "@screen/getScopeAnimHoldCoordinator";
export {
  default as resolveAnimHold,
  parkSurvivesRelease,
  type ResolveAnimHoldInput
} from "@screen/resolveAnimHold";
export {
  default as releaseAnimHold,
  type ReleaseAnimHoldElements,
  type ReleaseAnimHoldInput
} from "@screen/releaseAnimHold";
export {
  default as createScreenHold,
  completeAnimRelease,
  startAnimRelease,
  type AnimRelease,
  type ScreenHold,
  type ScreenHoldInput,
  type ScreenHoldRender
} from "@screen/createScreenHold";
export { default as measureScreenSurface } from "@screen/measureScreenSurface";
export {
  commitSharedBarHeight,
  measuredBarMetadata,
  nextBarMeasurement,
  reservedBarHeight,
  sharedBarKey,
  type CommitSharedBarHeightInput,
  type SharedBarMeasurement
} from "@screen/sharedBarHeight";
export {
  default as resolveContentSettle,
  type ResolveContentSettleInput
} from "@screen/resolveContentSettle";
// Engine probe (Blink vs everything else). Public for bindings whose release
// policy branches per engine — the entry content-settle gate runs only where
// the compiled (untouched) animation is the driver (non-Blink).
export { detectBlinkEngine, isDesktopBlink, isLegacyAndroidBlink } from "@platform/engineProbes";
// Steady-60 desktop session predicate (see steadySixtyCadence.ts). What still
// keys on it is the render-settle gate's default, which is a claim about the
// panel's rate; the desktop defaults that are about Blink's layer handling or
// a desktop's memory read `isDesktopBlink` instead.
export { steadySixtyDesktopProfile } from "@platform/steadySixtyCadence";
export {
  resolveSwipeOptions,
  DEFAULT_COMMIT_FRACTION,
  DEFAULT_COMMIT_VELOCITY,
  type ResolvedSwipe
} from "@transition/resolveSwipeOptions";
export { default as swipeTouchAction } from "@transition/swipeTouchAction";
export type { SwipeOptions, SwipeStop } from "@transition/typing";
export {
  swipeSettleSeconds,
  MIN_SETTLE_SECONDS,
  type SwipeSettleInput
} from "@transition/swipeSettle";

export { default as observeBarHeight, readBarHeight } from "@screen/observeBarHeight";
export { default as publishRideBox } from "@screen/publishRideBox";
export {
  percentRatio,
  resolveRideTarget,
  rideLength,
  RIDE_HEIGHT_VAR
} from "@transition/rideOffset";
export {
  default as observeViewportScrollHeight,
  isKeyboardVisible
} from "@screen/observeViewportScrollHeight";

// One-shot GPU pipeline prewarm (see the module): front-loads Graphite/Dawn
// pipeline compilation at boot idle so a cold cache's ~100ms GPU stalls never
// land inside the first transition.
export { default as ensureGpuPipelinePrewarm } from "@core/engine/gpuPipelinePrewarm";

// Off-main decode-to-scale for oversized images (WebKit decodes synchronously
// on the main thread at full source resolution, recurringly; see the module).
export {
  default as ensureImageDecodeOffloader,
  createImageDecodeOffloader,
  shouldOffloadImage,
  OVERSIZE_AREA_RATIO,
  OFFLOADED_SRC_ATTR,
  type OversizeInput
} from "@core/engine/imageDecodeOffloader";

// Transition types
export type {
  RegisterTransition,
  TransitionName,
  TransitionVariant,
  TransitionVariantValue,
  TransitionOptions,
  BaseTransition,
  Transition,
  SwipeInfo,
  SwipeAnimate
} from "@transition/typing";

// Decorator types
export type {
  RegisterDecorator,
  DecoratorName,
  DecoratorOptions,
  Decorator
} from "@transition/decorator/typing";

// Bar-transition types
export type {
  RegisterPartTransition,
  PartTransitionName,
  PartTransitionOptions,
  PartTransition
} from "@transition/partTransition/typing";

// Morph types
export type {
  RegisterMorphTransition,
  MorphTransitionName,
  MorphTransitionOptions,
  MorphTransition
} from "@transition/morphTransition/typing";

// Pure utils
export { default as isServer } from "@utils/isServer";
export { default as getParams } from "@utils/getParams";
export { default as getMatchedPathPattern } from "@utils/getMatchedPathPattern";
export { default as matchRoute, type RouteMatch } from "@utils/matchRoute";
export { default as matchesPathname } from "@utils/matchesPathname";
export { devFail, devWarn } from "@utils/devDiagnostics";
export { default as isOpaqueColor } from "@utils/isOpaqueColor";
export { default as buildRoutePath } from "@utils/buildRoutePath";
export {
  default as findScrollable,
  overflowsAxis,
  canProgrammaticallyScroll
} from "@utils/findScrollable";
