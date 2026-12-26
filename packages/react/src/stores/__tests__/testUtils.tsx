import { type PropsWithChildren } from "react";

import { createHostedScope } from "@flemo/core";

import StoreContext, { type FlemoStores } from "@stores/StoreContext";

// A fresh bundle per test, so hooks and components under test resolve the instances they would
// inside a Router and no state leaks from one test to the next.
export const createTestStores = createHostedScope;

export function storesWrapper(stores: FlemoStores) {
  return function StoresWrapper({ children }: PropsWithChildren) {
    return <StoreContext.Provider value={stores}>{children}</StoreContext.Provider>;
  };
}
