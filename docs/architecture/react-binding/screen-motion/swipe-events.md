# Swipe wiring and event behavior

A stable core `createSwipeController` reads live render values through the latest-ref pattern, `swipeEnvRef`. Core's `isReadyForDrag` decides from those values whether a drag may start. Pointer handlers forward native events. Core's `guardSwipeTouch` attaches a non-passive `touchmove` listener that prevents native scroll only after the controller claims a drag.

The dragged screen and the screen whose decorator moves are different `ScreenMotion` instances. The dragged one passes `setDecoratorFollower` to its controller, and the one underneath calls `followDrag` when its decorator element mounts. Both go through `stores.navigate`, the Router scope they share.

Recognition requires 8px of movement and a 3:1 primary-axis lead, preventing vertical scroll jitter from becoming page-wide horizontal back. `pointercancel` always settles without navigation.

PUSHING/REPLACING destinations remain hit-testable so a touch started during transition can scroll after landing.

While core's `blocksActivation` holds, which is until a push or replace completes, the outer capture handler stops `click` before it reaches the target, suppressing React handlers and native listeners on descendants of the React root. Listeners above the root (`document`/`window`) still observe the click.

Lower-level pointer/mouse events remain observable to preserve native scroll targeting. Consumers should commit navigation from `click`, not `pointerdown`/`pointerup`.
