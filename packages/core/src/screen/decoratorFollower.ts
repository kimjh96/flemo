import type { NavigateStoreApi } from "@navigate/store";

// A drag belongs to the screen on top, but the decorator it moves is the one of
// the screen underneath, and that screen can replace the element while the
// finger rests: its first overlay opening or its last one closing moves the
// decorator between the screen and the layer host. No pointer event follows, so
// the screen that mounted the new element has to reach the drag itself.
//
// One per Router scope, because a Router has at most one drag at a time.
const followers = new WeakMap<NavigateStoreApi, () => void>();

/**
 * Publish how the running drag puts its decorators where the finger is, or null
 * once the finger has let go.
 */
export const setDecoratorFollower = (
  store: NavigateStoreApi,
  follower: (() => void) | null
): void => {
  if (follower) followers.set(store, follower);
  else followers.delete(store);
};

/**
 * Put a decorator that has just mounted where the finger is. A binding calls
 * this before the browser paints it. Without a drag it does nothing.
 */
export const followDrag = (store: NavigateStoreApi): void => followers.get(store)?.();
