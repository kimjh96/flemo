import buildRoutePath from "@utils/buildRoutePath";

import { ancestry, describeAncestry, ownsRoute, type RouterScopeNode } from "./routerScopeChain";

// The type below is derived from this list, so the two cannot drift apart.
const KEYWORDS = ["current", "parent", "root", "nearest-owner"] as const;

/**
 * The relative ways to name a Router without knowing its name.
 *
 * - `current`: the nearest enclosing Router, and the default.
 * - `parent`: the Router that encloses the current one.
 * - `root`: the outermost Router of the current chain.
 * - `nearest-owner`: the first Router, current then ancestors, that declares
 *   the path. It needs a path, so a pathless `pop` falls back to `current`.
 *
 * Every one of them walks the ancestor chain, so none can reach a sibling.
 */
export type RouterScopeKeyword = (typeof KEYWORDS)[number];

// Where a navigation runs. A bare string is read as a KEYWORD first and as a
// Router name second, so `{ name: "parent" }` / `{ scope: "parent" }` are the
// unambiguous forms for a Router whose name collides with a keyword.
//
// `Name` is open here. The binding owns the registry its users augment, so it
// closes the set with the names registered there.
export type RouterTarget<Name = string> =
  RouterScopeKeyword | Name | { name: Name } | { scope: RouterScopeKeyword };

interface ResolveRouterTargetInput {
  // The scope the call was made from (the nearest Router's node).
  from: RouterScopeNode;
  // The requested target; undefined means "current" (the legacy default).
  target?: RouterTarget;
  // The route pattern being navigated to. Absent for `pop`, which carries no
  // path — only `nearest-owner` needs one.
  path?: string;
  // The concrete pathname `path` + params compiles to, so a Router declaring a
  // superset pattern (`/files/*splat`) still counts as the owner.
  pathname?: string;
}

interface RouterTargetResolution {
  // The Router to run the navigation against, or null when the target could
  // not be resolved at all.
  node: RouterScopeNode | null;
  // A development diagnostic. With `node` null it describes why nothing could
  // be selected (a hard error); with a node present it describes a FALLBACK
  // that was taken (a warning).
  message: string | null;
}

const isKeyword = (value: string): value is RouterScopeKeyword =>
  (KEYWORDS as readonly string[]).includes(value);

// Pick the Router a target names. Pure: it only reads the scope chain the
// binding built.
function resolveRouterTarget({
  from,
  target,
  path,
  pathname
}: ResolveRouterTargetInput): RouterTargetResolution {
  // The legacy default: the nearest Router, exactly as before this API existed.
  if (target === undefined) return { node: from, message: null };

  let keyword: RouterScopeKeyword | null = null;
  let name: string | null = null;

  if (typeof target === "string") {
    if (isKeyword(target)) keyword = target;
    else name = target;
  } else if ("scope" in target) {
    keyword = target.scope;
  } else {
    name = target.name;
  }

  if (name !== null) {
    // Names resolve along the ACTIVE chain only (current + ancestors), never
    // across siblings: a sibling Router is not in this call's lineage, and
    // picking one would move a stack the caller cannot see.
    const match = ancestry(from).find((node) => node.name === name);
    if (!match) {
      return {
        node: null,
        message:
          `no <Router name="${name}"> encloses this call. ` +
          `Routers in scope: ${describeAncestry(from)}.`
      };
    }
    return { node: match, message: null };
  }

  switch (keyword) {
    case "parent": {
      if (!from.parent) {
        return {
          node: null,
          message:
            'router: "parent" was requested, but the enclosing <Router> is the outermost one ' +
            "(it has no parent Router)."
        };
      }
      return { node: from.parent, message: null };
    }
    case "root": {
      const chain = ancestry(from);
      return { node: chain[chain.length - 1]!, message: null };
    }
    case "nearest-owner": {
      if (!path) {
        return {
          node: from,
          message:
            'router: "nearest-owner" needs a route to search for, and pop() carries none. ' +
            'Falling back to "current" — name the Router explicitly for a cross-Router pop.'
        };
      }
      const owner = ancestry(from).find((node) => ownsRoute(node, path, pathname));
      if (!owner) {
        return {
          node: null,
          message:
            `no <Router> in scope declares a <Route path="${path}">. ` +
            `Routers in scope: ${describeAncestry(from)}.`
        };
      }
      return { node: owner, message: null };
    }
    default:
      return { node: from, message: null };
  }
}

export interface ResolveNavigationRouterInput {
  // The scope the call was made from (the nearest Router's node).
  from: RouterScopeNode;
  // The requested target; undefined means the nearest Router.
  target?: RouterTarget;
  // The route pattern being navigated to and its params. Absent for `pop`.
  path?: string;
  params?: object;
}

export interface NavigationRouterDiagnostic {
  // An "error" throws in development, a "warning" only reports. Production does
  // neither, so whether the navigation runs depends on `node` alone.
  severity: "error" | "warning";
  message: string;
}

export interface NavigationRouterResolution {
  // The Router to run the navigation against, or null to run none.
  node: RouterScopeNode | null;
  diagnostic: NavigationRouterDiagnostic | null;
}

// The concrete pathname, so ownership can be judged on it (a Router declaring
// `/files/*splat` owns `/files/a`). A compile failure is not this step's
// business: swallow it so the error still surfaces where it always did, inside
// the navigation task, and ownership falls back to comparing the patterns.
const compilePathname = (path: string, params?: object): string | undefined => {
  try {
    return buildRoutePath(path, params as Record<string, unknown> | undefined).toPathname;
  } catch {
    return undefined;
  }
};

// Which Router a navigation runs against, and what to tell the developer about
// that choice. Synchronous on purpose: the binding calls it BEFORE any task is
// queued, so an error surfaces on the caller's own stack.
export default function resolveNavigationRouter({
  from,
  target,
  path,
  params
}: ResolveNavigationRouterInput): NavigationRouterResolution {
  const pathname = path ? compilePathname(path, params) : undefined;
  const { node, message } = resolveRouterTarget({ from, target, path, pathname });
  if (message !== null) {
    return { node, diagnostic: { severity: node ? "warning" : "error", message } };
  }

  // A path the target Router never declared cannot mount a screen there: the
  // renderer skips the entry and the region transitions to nothing. Explicit
  // targets are a new API, so they fail loudly in development; an implicit
  // (nearest-Router) target keeps its historical behavior and only warns,
  // unless that Router opted into `strictRoutes`.
  if (node && path && !ownsRoute(node, path, pathname)) {
    const where = node.name ? `<Router name="${node.name}">` : "the target <Router>";
    return {
      node,
      diagnostic: {
        severity: target !== undefined || node.strictRoutes ? "error" : "warning",
        message:
          `"${path}" is not declared by ${where}, so the navigation cannot mount a screen there. ` +
          'Declare a matching <Route>, target the Router that owns it, or use `router: "nearest-owner"`.'
      }
    };
  }
  return { node, diagnostic: null };
}
