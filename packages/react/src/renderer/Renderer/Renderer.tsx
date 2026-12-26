import { useContext, type PropsWithChildren } from "react";

import { createScreenSelector, matchRoute } from "@flemo/core";

import ParamsProvider from "@screen/ParamsProvider";
import ScreenContext from "@screen/ScreenContext";

import getDeclaredRoutes from "@utils/getDeclaredRoutes";

import useHistoryStore from "@stores/useHistoryStore";
import useStores from "@stores/useStores";

import RouterIdContext from "../../RouterIdContext";

function Renderer({ children }: PropsWithChildren) {
  const index = useHistoryStore((state) => state.index);
  const histories = useHistoryStore((state) => state.histories);
  // This Router's bundle, pinned onto each screen's context so screen-scoped
  // consumers stay bound to the OWNING scope even under a nested Router's
  // StoreContext (see ScreenContextProps.navigateStore).
  const stores = useStores();
  // The screen ENCLOSING this Router, when it is nested. At the root the default
  // context's isPrev=false leaves the selection untouched.
  const enclosing = useContext(ScreenContext);
  // This Renderer's Router identity — every screen it mounts is OWNED by it.
  const routerId = useContext(RouterIdContext);

  // Selection (which screens stack, active/prev/zIndex, transition names) is a
  // pure derivation in @flemo/core, and so is the match of each screen to a
  // declared path; React only mounts the Route child that declared it.
  const routes = getDeclaredRoutes(children);
  const declaredPaths = routes.map((route) => route.props.path);
  return createScreenSelector(histories, index, enclosing.isPrev).map((selection) => {
    const match = matchRoute(declaredPaths, selection.pathname);
    if (!match) return null;

    return (
      <ScreenContext.Provider
        // A hydration seed is renamed to its browser entry's id while mounted;
        // its render key stays, so the rename does not remount the screen.
        key={selection.renderKey ?? selection.id}
        value={{
          ...selection,
          navigateStore: stores.navigate,
          routerId: routerId ?? undefined,
          routePath: match.routePath
        }}
      >
        <ParamsProvider>{routes[match.index]}</ParamsProvider>
      </ScreenContext.Provider>
    );
  });
}

export default Renderer;
