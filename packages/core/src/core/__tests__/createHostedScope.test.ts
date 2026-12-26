import { afterEach, describe, expect, it } from "vitest";

import createHostedScope from "@core/createHostedScope";

import { consumeSelfInducedPop } from "@navigate/selfPopGuard";

describe("createHostedScope", () => {
  afterEach(() => {
    while (consumeSelfInducedPop());
  });

  it("shares one guard between marking, reading and consuming a self-induced pop", () => {
    const scope = createHostedScope();
    expect(scope.selfInducedPending?.()).toBe(false);

    scope.markSelfInduced();
    expect(scope.selfInducedPending?.()).toBe(true);

    expect(scope.consume()).toBe(true);
    expect(scope.selfInducedPending?.()).toBe(false);
  });
});
