import { expect, it } from "vitest";

import swipeTouchAction from "@transition/swipeTouchAction";

// `pan-x` lets the browser pan horizontally, so naming the swipe's own axis
// would hand the browser the gesture flemo needs.
it("leaves the browser every axis except the one the swipe uses", () => {
  expect(swipeTouchAction("x")).toBe("pan-y");
  expect(swipeTouchAction("y")).toBe("pan-x");
  expect(swipeTouchAction(undefined)).toBe("auto");
});
