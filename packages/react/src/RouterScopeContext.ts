import { createContext } from "react";

import type { RouterScopeNode } from "@flemo/core";

const RouterScopeContext = createContext<RouterScopeNode | null>(null);

export default RouterScopeContext;
