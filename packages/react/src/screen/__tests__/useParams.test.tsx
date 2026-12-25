import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import useParams from "@screen/ParamsProvider/useParams";

declare module "@Route" {
  interface RegisterRoute {
    "/users/:id": { id: string };
  }
}

function Probe() {
  const params = useParams<"/users/:id">();
  return <span data-testid="probe">{JSON.stringify(params)}</span>;
}

describe("useParams", () => {
  it("returns the default empty object when no provider wraps", () => {
    const { getByTestId } = render(<Probe />);
    expect(JSON.parse(getByTestId("probe").textContent ?? "{}")).toEqual({});
  });
});
