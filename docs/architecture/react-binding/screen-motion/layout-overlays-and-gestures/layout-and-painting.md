# Screen layout and painting

Core's `resolveScreenLayout` decides the positions, reserved system areas, scrolling box, and keyboard visibility below; the binding writes them into styles. Root screens and their viewport chrome use fixed positioning; contained screens use absolute positioning. The outer container applies `visibility: hidden` when `paintHidden` is true, independently of Activity effect teardown. It uses `isolation: isolate`, `contain: style`, and core's `heldScreenLevel(zIndex, hold)`: normally one above the stack position, and one below it during park-under.

The content wrapper has no explicit transform or compositing promotion. Scroll overflow belongs to the wrapper when `contentScrollable` is true and to the scope when false. While `isKeyboardVisible` holds, `bottomDisplay` hides the bottom shared-bar spacer, bottom shared bar, and system-navigation chrome. `touchAction` comes from core's `swipeTouchAction`: `pan-y` for horizontal swipe authoring, `pan-x` for vertical.

Children mount with the screen inside the layer providers; there is no release-gated shell-first child mount. Core's `enteringInitialStyle` takes the hold and returns no inline style for park-under and park-over. Consumer `props.style` is spread last.
