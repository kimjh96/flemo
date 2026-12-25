import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import useScreen from "@screen/useScreen";

function Probe() {
  const screen = useScreen();
  return <span data-testid="probe">{JSON.stringify(screen)}</span>;
}

describe("useScreen", () => {
  it("returns the default context shape when rendered outside of any provider", () => {
    const { getByTestId } = render(<Probe />);
    const ctx = JSON.parse(getByTestId("probe").textContent ?? "{}");
    expect(ctx.id).toBe("");
    expect(ctx.isActive).toBe(false);
    expect(ctx.isRoot).toBe(true);
    expect(ctx.zIndex).toBe(0);
    expect(ctx.transitionName).toBe("none");
  });
});
