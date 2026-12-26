import { useContext } from "react";

import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import Renderer from "@renderer/Renderer";

import ScreenContext from "@screen/ScreenContext";

import Route from "@Route";
import { createTestStores, storesWrapper } from "@stores/__tests__/testUtils";

import type { FlemoStores } from "@stores/StoreContext";

let stores: FlemoStores;
let wrapper: ReturnType<typeof storesWrapper>;

beforeEach(() => {
  // Fresh request-scoped stores per test; Renderer reads them via context. A fresh history store
  // starts empty (index -1), the same snapshot the server sees before a Router seeds it.
  stores = createTestStores();
  wrapper = storesWrapper(stores);
});

const seed = (entries: Array<{ id: string; pathname: string; params?: object }>) => {
  stores.history.setState({
    index: entries.length - 1,
    histories: entries.map((e) => ({
      id: e.id,
      pathname: e.pathname,
      params: e.params ?? {},
      transitionName: "cupertino"
    }))
  });
};

describe("Renderer", () => {
  it("renders nothing when history is empty", () => {
    const { container } = render(
      <Renderer>
        <Route path="/" element={<div data-testid="root">root</div>} />
      </Renderer>,
      { wrapper }
    );
    expect(container.querySelector('[data-testid="root"]')).toBeNull();
  });

  it("stacks screens in history order, each mounted from its matched Route", () => {
    seed([
      { id: "a", pathname: "/" },
      { id: "b", pathname: "/posts/42" }
    ]);
    const { getByTestId } = render(
      <Renderer>
        <Route path="/" element={<div data-testid="home">home</div>} />
        <Route path="/posts/:id" element={<div data-testid="post">post</div>} />
      </Renderer>,
      { wrapper }
    );
    const post = getByTestId("post");
    expect(getByTestId("home").compareDocumentPosition(post)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it("falls through Routes in order, the first matching Route wins", () => {
    seed([{ id: "a", pathname: "/users/me" }]);
    const { getByTestId, queryByTestId } = render(
      <Renderer>
        <Route path="/users/:id" element={<div data-testid="dynamic">dynamic</div>} />
        <Route path="/users/me" element={<div data-testid="static">static</div>} />
      </Renderer>,
      { wrapper }
    );
    expect(getByTestId("dynamic")).toBeDefined();
    expect(queryByTestId("static")).toBeNull();
  });

  it("preserves screen identity across re-renders via history id (no flicker)", () => {
    seed([{ id: "stable-id", pathname: "/" }]);
    const { getByTestId, rerender } = render(
      <Renderer>
        <Route path="/" element={<div data-testid="home">home</div>} />
      </Renderer>,
      { wrapper }
    );
    const first = getByTestId("home");
    rerender(
      <Renderer>
        <Route path="/" element={<div data-testid="home">home</div>} />
      </Renderer>
    );
    expect(getByTestId("home")).toBe(first);
  });

  it("covers a nested Router's screens while the screen enclosing it is covered", () => {
    seed([{ id: "inner", pathname: "/" }]);
    const covered: boolean[] = [];
    function Inner() {
      const screen = useContext(ScreenContext);
      covered.push(screen.isPrev);
      return null;
    }
    function CoveredScreen() {
      const screen = useContext(ScreenContext);
      return (
        <ScreenContext.Provider value={{ ...screen, isPrev: true }}>
          <Renderer>
            <Route path="/" element={<Inner />} />
          </Renderer>
        </ScreenContext.Provider>
      );
    }
    render(<CoveredScreen />, { wrapper });

    expect(covered).toEqual([true]);
  });
});
