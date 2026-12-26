import createNavigationController, {
  type NavigateOptions,
  type PopOptions
} from "@navigate/createNavigationController";

import buildRoutePath from "@utils/buildRoutePath";
import { devFail, devWarn } from "@utils/devDiagnostics";

import resolveNavigationRouter, { type RouterTarget } from "./resolveNavigationRouter";

import type { FlemoStores } from "./createRouterScope";
import type { RouterScopeNode } from "./routerScopeChain";

export interface RouterNavigatorInput {
  /** The nearest Router's node, or null under a bare store bundle. */
  scope: RouterScopeNode | null;
  stores: FlemoStores;
  /** The Router a call runs against when it names none. */
  defaultTarget?: RouterTarget;
}

export interface NavigationTargetOption {
  router?: RouterTarget;
}

type NavigateToPath = (
  path: string,
  params?: object,
  options?: NavigateOptions & NavigationTargetOption
) => Promise<void>;

export interface RouterNavigator {
  push: NavigateToPath;
  replace: NavigateToPath;
  pop: (options?: PopOptions & NavigationTargetOption) => Promise<void>;
}

// A custom host or a test provides stores without a Router. A chain of one keeps
// the default target working there, and an explicit target reports that no such
// Router exists instead of silently running somewhere else.
const standaloneNode = (stores: FlemoStores): RouterScopeNode => ({
  stores,
  routePaths: [],
  strictRoutes: false,
  parent: null,
  depth: 0
});

/**
 * `push`, `replace` and `pop` for the Router each call names.
 *
 * The Router is resolved synchronously, before any task is queued. The whole
 * navigation then runs against that Router's own stores, driver and self-pop
 * guard, and a development error is thrown on the caller's own stack rather than
 * as an unhandled rejection. A call that resolves to no Router does nothing.
 */
export default function createRouterNavigator({
  scope,
  stores,
  defaultTarget
}: RouterNavigatorInput): RouterNavigator {
  const from = scope ?? standaloneNode(stores);

  const selectController = (target: RouterTarget | undefined, path?: string, params?: object) => {
    const { node, diagnostic } = resolveNavigationRouter({
      from,
      target: target ?? defaultTarget,
      path,
      params
    });
    if (diagnostic) {
      const report = diagnostic.severity === "error" ? devFail : devWarn;
      report(diagnostic.message);
    }
    if (!node) return null;

    return createNavigationController({
      stores: node.stores,
      buildPathname: (routePath, routeParams) =>
        buildRoutePath(routePath, routeParams as Record<string, unknown>),
      driver: node.stores.driver,
      markSelfInduced: node.stores.markSelfInduced
    });
  };

  const navigateToPath =
    (method: "push" | "replace"): NavigateToPath =>
    (path, params, options) => {
      const routeParams = params ?? {};
      const controller = selectController(options?.router, path, routeParams);
      return controller ? controller[method](path, routeParams, options) : Promise.resolve();
    };

  return {
    push: navigateToPath("push"),
    replace: navigateToPath("replace"),
    pop: (options) => {
      const controller = selectController(options?.router);
      return controller ? controller.pop(options) : Promise.resolve();
    }
  };
}
