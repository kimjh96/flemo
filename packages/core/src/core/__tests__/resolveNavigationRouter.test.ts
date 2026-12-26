import { describe, expect, it } from "vitest";

import createRouterScope from "../createRouterScope";
import resolveNavigationRouter from "../resolveNavigationRouter";
import { findDuplicateNamedAncestor, type RouterScopeNode } from "../routerScopeChain";

// The pure half of cross-Router navigation: given a scope chain (what each
// <Router> publishes) and a target, which Router runs the navigation. No React,
// no DOM — the binding only feeds it the chain it already built.
const node = (
  name: string | undefined,
  routePaths: string[],
  parent: RouterScopeNode | null,
  strictRoutes = false
): RouterScopeNode => ({
  name,
  stores: createRouterScope({
    routePaths,
    pathname: "/",
    search: "",
    defaultTransitionName: "cupertino",
    memory: true,
    browserDriver: null,
    hostedScope: null
  }),
  routePaths,
  strictRoutes,
  parent,
  depth: parent ? parent.depth + 1 : 0
});

const app = () => node("app", ["/", "/members/:id", "/region", "/region/people"], null);

describe("resolveNavigationRouter: which Router a target names", () => {
  it('resolves "current", "parent" and "root"', () => {
    const root = app();
    const region = node("region", ["/region"], root);
    const inner = node("inner", ["/inner"], region);

    expect(resolveNavigationRouter({ from: inner, target: "current" }).node).toBe(inner);
    expect(resolveNavigationRouter({ from: inner, target: "parent" }).node).toBe(region);
    expect(resolveNavigationRouter({ from: inner, target: "root" }).node).toBe(root);
  });

  it('reports a hard error for "parent" at the top of the chain', () => {
    const root = app();

    const { node: resolved, diagnostic } = resolveNavigationRouter({
      from: root,
      target: "parent"
    });
    expect(resolved).toBeNull();
    expect(diagnostic?.severity).toBe("error");
    expect(diagnostic?.message).toMatch(/no parent Router/);
  });

  it("finds a named Router along the active chain", () => {
    const root = app();
    const region = node("region", ["/region"], root);
    const inner = node("inner", ["/inner"], region);

    expect(resolveNavigationRouter({ from: inner, target: "app" }).node).toBe(root);
    expect(resolveNavigationRouter({ from: inner, target: "region" }).node).toBe(region);
  });

  it("never reaches a sibling Router: an unknown name is an error listing the chain", () => {
    const root = app();
    const region = node("region", ["/region"], root);
    // A sibling of `region` is NOT in this chain, so its name is unreachable.
    node("sidebar", ["/sidebar"], root);

    const { node: resolved, diagnostic } = resolveNavigationRouter({
      from: region,
      target: "sidebar"
    });
    expect(resolved).toBeNull();
    expect(diagnostic?.severity).toBe("error");
    expect(diagnostic?.message).toMatch(/no <Router name="sidebar">/);
    expect(diagnostic?.message).toMatch(/"region" \(current\), "app" \(1 level\(s\) up\)/);
  });

  it("lists an unnamed Router by its position", () => {
    const region = node("region", ["/region"], node(undefined, ["/"], null));

    expect(resolveNavigationRouter({ from: region, target: "app" }).diagnostic?.message).toContain(
      '"region" (current), <unnamed> (1 level(s) up)'
    );
  });

  it("reads a bare string as a keyword first, and the object forms disambiguate", () => {
    const root = app();
    // A Router that named itself after a keyword.
    const parentNamed = node("parent", ["/weird"], root);
    const child = node("child", ["/child"], parentNamed);

    // Bare "parent" is the keyword: the enclosing Router.
    expect(resolveNavigationRouter({ from: child, target: "parent" }).node).toBe(parentNamed);
    // Same result here, but by NAME rather than by relationship.
    expect(resolveNavigationRouter({ from: child, target: { name: "parent" } }).node).toBe(
      parentNamed
    );
    // And a name lookup that collides with a keyword still resolves by name.
    expect(resolveNavigationRouter({ from: root, target: { name: "parent" } }).node).toBeNull();
    expect(resolveNavigationRouter({ from: child, target: { scope: "root" } }).node).toBe(root);
  });

  it('"nearest-owner" walks outwards to the first Router declaring the path', () => {
    const root = app();
    const region = node("region", ["/region", "/region/people"], root);

    const resolved = resolveNavigationRouter({
      from: region,
      target: "nearest-owner",
      path: "/members/:id",
      params: { id: "7" }
    });
    expect(resolved.node).toBe(root);
    expect(resolved.diagnostic).toBeNull();

    // The current Router owns it, so the walk stops immediately.
    expect(
      resolveNavigationRouter({
        from: region,
        target: "nearest-owner",
        path: "/region/people"
      }).node
    ).toBe(region);
  });

  it('"nearest-owner" errors when no Router in the chain declares the path', () => {
    const root = app();
    const region = node("region", ["/region"], root);

    const { node: resolved, diagnostic } = resolveNavigationRouter({
      from: region,
      target: "nearest-owner",
      path: "/unknown"
    });
    expect(resolved).toBeNull();
    expect(diagnostic?.severity).toBe("error");
    expect(diagnostic?.message).toMatch(/no <Router> in scope declares a <Route path="\/unknown">/);
  });

  it('"nearest-owner" falls back to "current" with a warning when there is no path (pop)', () => {
    const root = app();
    const region = node("region", ["/region"], root);

    const { node: resolved, diagnostic } = resolveNavigationRouter({
      from: region,
      target: "nearest-owner"
    });
    // A fallback, not a failure: a node AND a message.
    expect(resolved).toBe(region);
    expect(diagnostic).toMatchObject({
      severity: "warning",
      message: expect.stringMatching(/pop\(\) carries none/)
    });
  });
});

describe("resolveNavigationRouter: a path the Router does not declare", () => {
  const outside = { path: "/members/:id", params: { id: "7" } };

  it("is an error for an explicit target, and still names the Router production runs", () => {
    const root = app();
    const region = node("region", ["/region"], root);

    const { node: resolved, diagnostic } = resolveNavigationRouter({
      from: region,
      target: "current",
      ...outside
    });
    expect(resolved).toBe(region);
    expect(diagnostic?.severity).toBe("error");
    expect(diagnostic?.message).toMatch(
      /"\/members\/:id" is not declared by <Router name="region">/
    );
  });

  it("is a warning for the default target, unless the Router is strict", () => {
    const loose = node(undefined, ["/region"], null);
    const strict = node(undefined, ["/region"], null, true);

    expect(resolveNavigationRouter({ from: loose, ...outside }).diagnostic?.severity).toBe(
      "warning"
    );
    expect(resolveNavigationRouter({ from: strict, ...outside }).diagnostic?.severity).toBe(
      "error"
    );
  });

  it("does not report a superset pattern that matches the compiled pathname", () => {
    const files = node("files", ["/files/*splat"], null);

    expect(
      resolveNavigationRouter({ from: files, path: "/files/:id", params: { id: "a" } }).diagnostic
    ).toBeNull();
  });

  it("compares the patterns when the path cannot be compiled", () => {
    // The missing param is reported by the navigation task, not here.
    const members = node("members", ["/members/:id"], null);

    expect(resolveNavigationRouter({ from: members, path: "/members/:id" }).diagnostic).toBeNull();
  });

  it("still reports a path that can neither be compiled nor found by its pattern", () => {
    const region = node("region", ["/region"], null);

    expect(
      resolveNavigationRouter({ from: region, path: "/members/:id" }).diagnostic?.message
    ).toMatch(/"\/members\/:id" is not declared/);
  });

  it("does not report a Router with no declared routes", () => {
    // A bare StoreContext host (custom embedder, test bundle) publishes no
    // patterns: the check must never block a setup it cannot see into.
    expect(
      resolveNavigationRouter({ from: node(undefined, [], null), ...outside }).diagnostic
    ).toBeNull();
  });
});

describe("findDuplicateNamedAncestor", () => {
  it("finds an ancestor sharing the name", () => {
    const root = app();
    const middle = node("region", ["/region"], root);
    const leaf = node("app", ["/inner"], middle);

    expect(findDuplicateNamedAncestor(leaf)).toBe(root);
    expect(findDuplicateNamedAncestor(middle)).toBeNull();
  });

  it("ignores unnamed Routers", () => {
    const root = node(undefined, ["/"], null);
    const leaf = node(undefined, ["/inner"], root);

    expect(findDuplicateNamedAncestor(leaf)).toBeNull();
  });
});
