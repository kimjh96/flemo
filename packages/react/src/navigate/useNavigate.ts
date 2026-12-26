import { useContext } from "react";

import {
  createNavigationController,
  resolveNavigationRouter,
  type NavigateOptions,
  type PopOptions,
  type RouterScopeNode,
  type TransitionName
} from "@flemo/core";

import buildRoutePath from "@utils/buildRoutePath";
import { devFail, devWarn } from "@utils/devDiagnostics";

import useStores from "@stores/useStores";

import RouterScopeContext from "../RouterScopeContext";

import type { RouterTarget } from "../RouterTarget";
import type { RegisterRoute } from "@Route";

// The runtime orchestration lives in @flemo/core's createNavigationController;
// this hook is the thin React binding that wires the request-scoped stores +
// the typed path compiler and re-exposes push/replace/pop with route-typed
// signatures.
interface DistanceOptions {
  /**
   * How far into the existing stack the call reaches: the target is the screen
   * `skip` below the top. `pop` ends on it and defaults to 1, `replace`
   * replaces it, and `push` keeps it and stacks on top, both defaulting to 0.
   */
  skip?: number;
  /**
   * Reach the nearest screen matching this declared route instead of counting.
   * Mutually exclusive with `skip`, and it wins if both are given. An unmatched
   * pattern is a no-op for `pop` and `replace`, and a plain `push` for `push`.
   */
  until?: keyof RegisterRoute;
}

/**
 * Which Router a navigation runs against. Omitted, it is the NEAREST enclosing
 * `Router`.
 *
 * As a hook argument it is the default target for every call the hook returns;
 * as a per-call option it overrides that default. Resolution searches the
 * current Router and its ancestors, never a sibling. A pathless `pop` has no
 * route to look up, so `"nearest-owner"` cannot select a Router for it:
 * name the Router that handles it instead.
 */
export interface UseNavigateOptions {
  /** A Router `name`, or one of `current`, `parent`, `root`, `nearest-owner`. */
  router?: RouterTarget;
}

type RouteOptions = DistanceOptions &
  UseNavigateOptions & {
    transitionName?: TransitionName;
  };

type PopRouteOptions = DistanceOptions & UseNavigateOptions & { transitionName?: TransitionName };

/**
 * Returns `push`, `replace`, and `pop` for one Router's stack.
 *
 * Each call resolves its target Router first, so the whole navigation runs
 * against that Router's own history and stores. Paths are typed through
 * `RegisterRoute`, which is one global registry: a path can type-check while
 * the Router being navigated is not the one that declares it, and the entry
 * then has no `Route` to mount. Development reports that mismatch.
 *
 * Pass `transitionName` per call to override the Router's
 * `defaultTransitionName`. Every call returns a promise that settles when the
 * navigation task completes.
 *
 * A call that arrives while that Router is mid-transition is IGNORED rather
 * than queued, so the first tap wins and rapid taps never stack a replay.
 */
export default function useNavigate(defaults?: UseNavigateOptions) {
  const stores = useStores();
  const contextScope = useContext(RouterScopeContext);

  // The chain node is only missing when useNavigate runs under a bare
  // StoreContext (a custom host, a test bundle). Degrade to a single-node
  // chain: the default target keeps working unchanged, and an explicit target
  // reports "no such Router" instead of silently doing something else.
  const scope: RouterScopeNode = contextScope ?? {
    stores,
    routePaths: [],
    strictRoutes: false,
    parent: null,
    depth: 0
  };

  // Resolve the target Router and build ITS controller. Deliberately a
  // synchronous step taken BEFORE any task is queued: the whole navigation
  // then runs against the selected Router's own stores / driver / self-pop
  // guard from the first line (never "change the URL and hope another
  // Router's HistoryListener reacts"), and a development error surfaces on the
  // caller's own stack instead of as an unhandled promise rejection.
  const selectController = (target: RouterTarget | undefined, path?: string, params?: object) => {
    const { node, diagnostic } = resolveNavigationRouter({
      from: scope,
      // Call-level target wins over the hook-level default.
      target: target ?? defaults?.router,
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
        buildRoutePath(routePath, routeParams as RegisterRoute[keyof RegisterRoute]),
      driver: node.stores.driver,
      markSelfInduced: node.stores.markSelfInduced
    });
  };

  return {
    push: <T extends keyof RegisterRoute>(
      path: T,
      params?: RegisterRoute[T],
      options?: RouteOptions
    ) => {
      const controller = selectController(options?.router, path as string, params ?? {});
      return controller
        ? controller.push(path as string, params ?? {}, options as NavigateOptions)
        : Promise.resolve();
    },
    replace: <T extends keyof RegisterRoute>(
      path: T,
      params?: RegisterRoute[T],
      options?: RouteOptions
    ) => {
      const controller = selectController(options?.router, path as string, params ?? {});
      return controller
        ? controller.replace(path as string, params ?? {}, options as NavigateOptions)
        : Promise.resolve();
    },
    pop: (options?: PopRouteOptions) => {
      const controller = selectController(options?.router);
      return controller ? controller.pop(options as PopOptions) : Promise.resolve();
    }
  };
}
