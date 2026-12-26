import { createContext, useContext } from "react";

import { BROWSER_VIEWPORT, type ScreenViewport } from "@flemo/core";

const ScreenViewportContext = createContext<ScreenViewport>(BROWSER_VIEWPORT);

export function useScreenViewport() {
  return useContext(ScreenViewportContext);
}

export default ScreenViewportContext;
