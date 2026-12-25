import { parse } from "path-to-regexp";
import { describe, expect, it } from "vitest";

import buildRoutePath from "@utils/buildRoutePath";

describe("buildRoutePath", () => {
  it("compiles path params and appends extra params as search", () => {
    const result = buildRoutePath("/users/:id", { id: 42, ref: "home" });

    expect(result.toPathname).toBe("/users/42");
    expect(result.pathname).toBe("/users/42?ref=home");
  });

  it("fills multiple path params in order", () => {
    const result = buildRoutePath("/users/:userId/posts/:postId", { userId: 42, postId: "abc" });

    expect(result.toPathname).toBe("/users/42/posts/abc");
    expect(result.pathname).toBe("/users/42/posts/abc");
  });

  it("handles undefined params by falling back to an empty object", () => {
    const result = buildRoutePath("/about", undefined);

    expect(result.toPathname).toBe("/about");
    expect(result.pathname).toBe("/about");
  });

  it("URL-encodes query values", () => {
    const result = buildRoutePath("/q", { q: "hello world" });

    expect(result.pathname).toBe("/q?q=hello+world");
  });

  it("accepts pre-parsed token data instead of a string pattern", () => {
    const result = buildRoutePath(parse("/posts/:id"), { id: "7", tab: "x" });

    expect(result.toPathname).toBe("/posts/7");
    expect(result.pathname).toBe("/posts/7?tab=x");
  });
});
