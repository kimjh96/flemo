import { Children, isValidElement, type ReactElement, type ReactNode } from "react";

import type { RouteProps } from "@Route";

// Judged by `path` and not by `type === Route`, so a component that wraps Route
// and takes its `path` still declares one. Anything else beside the routes, a
// header or text, has no path to match, and path-to-regexp throws on `undefined`.
export default function getDeclaredRoutes(children: ReactNode): ReactElement<RouteProps>[] {
  return Children.toArray(children).filter(
    (child): child is ReactElement<RouteProps> =>
      isValidElement<Partial<RouteProps>>(child) && child.props.path !== undefined
  );
}
