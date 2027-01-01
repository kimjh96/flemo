# API design

flemo provides what a navigation can do. The app decides when to use it. Read this before adding or changing a public option, because it settles where the option belongs.

## Where an option belongs

Ask these in order and stop at the first yes.

1. **Is it a product requirement or a design judgment?** Leave it to the app, and give the app what it needs to decide.
2. **Can it differ between two navigations that use the same screen and the same transition?** Put it on the navigation call (`push`, `replace`, `pop`).
3. **Does it define the motion, or the gesture that drives the motion?** Put it on the transition.

## Why

- **The context belongs to the navigation, not the screen.** The same screen can need different treatment depending on where the user came from, and the code that calls `push` is what knows that.
- **A transition is reusable because it does not know where it is used.** If it carried a condition that changes per navigation, two transitions with identical motion would have to exist just to differ in that condition.
- **Independent choices stay independent options.** The app can then combine them in ways flemo did not anticipate.
- **The author judges whether a combination makes sense.** flemo does not guess the intent, block the combination, or correct it. Document what each option does and does not do instead.

## Examples

| Decision | Place | Reason |
| --- | --- | --- |
| `transitionName` | Navigation call | The same screen can open with a different transition depending on where it was opened from. |
| `swipe` | Transition | Following the finger is part of the motion. |
| Whether a transition covers the whole screen | App | It is a design choice, made by writing or choosing the transition. |

## Related

- [Transition authoring](../instructions/transition-authoring.md) covers how to write a transition.
- [React binding](react-binding.md) covers how the binding exposes navigation.
