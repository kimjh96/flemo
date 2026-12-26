# Core APIs and binding integration

The supplied `packages/core/src/index.ts` establishes export availability, not verification of the exported implementations.

## Import boundary

Import public APIs from `@flemo/core`; the barrel's internal aliases are implementation locations, not consumer import paths. See [ownership and protocol](../ownership-and-protocol.md) for binding responsibilities.

`TaskManager` and the historical misspelling `TaskManger` re-export the same default from `@core/TaskManager`. Use `TaskManager` in new code; `TaskManger` remains available for compatibility.

| Area | Exported entrypoints |
| --- | --- |
| History | `createHistoryStore`, `seedInitialHistory`, `currentPathname`, `ensureWindowHistoryState`, `resolveInitialLocation`, `seedRouterEntry`, `stampRouterEntry`, `usesMemoryHistory`, `createRouterDriver`, `createHistorySync`, `ensureScopeHistorySync`, `releaseScopeHistorySync`, `createBrowserHistoryDriver`, `createMemoryHistoryDriver` |
| Navigation | `createNavigateStore`, `pinRestingStatus`, `markSelfInducedPop`, `consumeSelfInducedPop`, `createSelfPopGuard`, `createNavigationController` |
| Step navigation | `createStepController`, `readStepParams`, `appendParamsQuery`, `buildStepPathname`, `subscribeStepParamsRestore`, `isOutsideScreen`, `subscribeOutsideScreenStep` |
| Router and screen state | `createRouterScope`, `createHostedScope`, `resolveRouterIdentity`, `adoptEntryIdentity`, `resolveNavigationRouter`, `createRouterNavigator`, `findDuplicateNamedAncestor`, `createScreenStore`, `createScreenSelector`, `computeScreenFreeze`, `computeScreenFreezeMode`, `settleFrozen`, `scheduleFreeze`, `settleHidden`, `scheduleHide`, `participatesInTransition`, `findTransitionPartnerId`, `blocksActivation`, `isReadyForDrag` |
| Transition definitions | `createTransition`, `createRawTransition`, `transitionMap`, `resolveTransition`, `createTransitionStore`, `DEFAULT_TRANSITION_NAME` |
| Decorator definitions | `createDecorator`, `createRawDecorator`, `decoratorMap`, `resolveDecoratorTiming` |
| Part definitions | `createPartTransition`, `createRawPartTransition`, `partTransitionMap` |
| Morph definitions | `createMorphTransition`, `createRawMorphTransition`, `morphTransitionMap`, `DEFAULT_MORPH_TRANSITION_NAME` |
| Presets | `cupertino`, `material`, `layout`, `none`, `overlay`, `shared`, `textMorph`, `zoomMorph` |

Associated store, controller, history, transition, registration, option, and lifecycle types are also exported, including the types `SwipeOptions` and `SwipeStop`. Use `import type` for type-only contracts.

## Styles and binding integration

| Area | Exports |
| --- | --- |
| Styles | `compileTransitionStyles`, `applyTransitionStyles`, `registerTransitionDefinitions`, `enteringInitialStyle` |
| Compiler helpers | `animationName`, `variantHasAnimation`, `targetToDecls`, `collectAnimatedProperties`, `easingToCss`, `HEAD_ANIMATION_SUFFIXES`, type `CssDecl` |
| Imperative animation | `animateInline`, `clearInlineAnimation` |
| Engine and swipe | `createTransitionEngine` and its lifecycle types; `createSwipeController` and its configuration and element types; `guardSwipeTouch`, `swipeTouchAction`, `setDecoratorFollower`, `followDrag` |
| Shared elements | `attachMorph`, `AttachMorphOptions`, `registerMorphLayer`, `beginMorphSwipe`, `MorphSwipe`, `createMorphDragHandlers`, `MorphDragHandlers` |
| Part layers | `registerPartLayer`, `resolvePartLayer` |
| Holds and shared bars | `animHoldKey`, `scheduleAnimHoldRelease`, `createAnimHoldCoordinator`, `getScopeAnimHoldCoordinator`, `animHoldGroupKey`, `eagerlyDecodeImages`, `ANIM_HOLD_RELEASE_BACKSTOP_MS`, `createScreenHold`, `startAnimRelease`, `completeAnimRelease`, `resolveAnimHold`, `parkSurvivesRelease`, `releaseAnimHold`, `resolveContentSettle`, `computeBarRiding`, `sharedBarsMatch`, `sharedBarKey`, `reservedBarHeight`, `measuredBarMetadata`, `nextBarMeasurement`, `commitSharedBarHeight` |
| Measurement and geometry | `observeBarHeight`, `readBarHeight`, `publishRideBox`, `percentRatio`, `resolveRideTarget`, `rideLength`, `RIDE_HEIGHT_VAR`, `observeViewportScrollHeight`, `isKeyboardVisible`, `measureScreenSurface` |
| Screen layout | `resolveScreenLayout`, `isNestedRouter`, `resolveRouterViewport`, `BROWSER_VIEWPORT`, `CONTAINED_VIEWPORT`, `SCREEN_REGION_STYLE`, `NESTED_ROUTER_REGION_STYLE` |
| Overlays and element ownership | `resolveLayerHost`, `createLayerSlotRegistry`, `resolveElementOwner`, `morphOwnership` |
| Swipe options and settlement | `resolveSwipeOptions`, `DEFAULT_COMMIT_FRACTION`, `DEFAULT_COMMIT_VELOCITY`, `swipeSettleSeconds`, `MIN_SETTLE_SECONDS`, and associated input and result types |

These declarations establish public core access, not public React component exports. The barrel does not contain the swipe constants' numeric values or settlement algorithms.

## Runtime and platform

`startFlemoRuntime` is public. Its source comment describes shared ambient machinery started for a Router mount and released on unmount. Lower-level exports include `ensureGpuPipelinePrewarm`, `ensureImageDecodeOffloader`, `createImageDecodeOffloader`, `shouldOffloadImage`, and `OVERSIZE_AREA_RATIO`.

`resolvePlatformProfile`, `PlatformProfile`, and `PlatformProfileInput` provide the binding's policy interface. The barrel also exposes `governedCompiledActive`, `detectBlinkEngine`, `isDesktopBlink`, `isLegacyAndroidBlink`, and `steadySixtyDesktopProfile`. Their availability does not supersede the canonical instruction to resolve named profile decisions rather than re-derive browser policy in the binding. Barrel comments alone do not establish current routing defaults.

## DOM protocol and utilities

Protocol exports include `FLEMO_ATTR_PREFIX`, `FLEMO_ATTRIBUTES`, `attrSelector`, `attrValueSelector`, hold names and paused values, and selected screen, bar, decorator, layer, morph, Part, Router, runtime, and tooling constants. `SKIP_ANIMATION_ATTR` is exported through engine types. Declaration in the attribute module does not automatically establish export from the public barrel; these are separate boundaries.

`packages/core/src/dom/index.ts` lists the protocol constants and the stacking exports, and the barrel re-exports that list.

The attribute sets a binding spreads onto its elements are `screenAttributes`, `sharedBarAttributes`, `sharedBarSpacerAttributes`, `partAttributes`, `decoratorAttributes`, `layerHostAttributes`, `layerSlotAttributes`, and `morphAttributes`, with their input types.

Stacking exports are `OVERLAY_LEVEL`, `SCREEN_STACKING_ORDER`, `UNNUMBERED_LEVEL`, `screenLevel`, `heldScreenLevel`, `layerSlotLevel`, and `layerDimLevel`. `resolveDecoratorPlacement` says whether a screen's decorator is drawn in the screen, in the layer host, or not yet. `TRANSITIONAL_STATUS_VALUES` is also public. See [binding lifecycle and DOM protocol](../../motion-engine/binding-lifecycle-and-dom-protocol.md) for ownership contracts.

Utility exports are `isServer`, `getParams`, `getMatchedPathPattern`, `matchesPathname`, `matchRoute`, `devWarn`, `devFail`, `isOpaqueColor`, `buildRoutePath`, `findScrollable`, `overflowsAxis`, and `canProgrammaticallyScroll`.
