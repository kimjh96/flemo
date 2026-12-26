import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import ParamsProvider from "@screen/ParamsProvider";
import ScreenContext, { type ScreenContextProps } from "@screen/ScreenContext";

import useParams from "@screen/ParamsProvider/useParams";
import { createTestStores } from "@stores/__tests__/testUtils";
import StoreContext from "@stores/StoreContext";

const screenContext = (id: string, isActive: boolean): ScreenContextProps => ({
  id,
  isActive,
  isRoot: false,
  isPrev: !isActive,
  zIndex: isActive ? 1 : 0,
  pathname: `/${id}`,
  params: { tab: id },
  transitionName: "cupertino",
  prevTransitionName: "cupertino",
  routePath: `/${id}`
});

function Tab({ of }: { of: string }) {
  const { tab } = useParams() as { tab: string };
  return <p data-testid={of}>{tab}</p>;
}

describe("ParamsProvider", () => {
  it("gives the step a traversal lands on to the active screen, not the covered one", async () => {
    render(
      <StoreContext.Provider value={createTestStores()}>
        {[screenContext("covered", false), screenContext("active", true)].map((value) => (
          <ScreenContext.Provider key={value.id} value={value}>
            <ParamsProvider>
              <Tab of={value.id} />
            </ParamsProvider>
          </ScreenContext.Provider>
        ))}
      </StoreContext.Provider>
    );

    const frame = { step: true, params: { tab: "restored" } };
    window.history.replaceState(frame, "", "/active?tab=restored");
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate", { state: frame }));
    });

    await waitFor(() => expect(screen.getByTestId("active").textContent).toBe("restored"));
    expect(screen.getByTestId("covered").textContent).toBe("covered");
  });
});
