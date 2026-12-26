import { describe, expect, it } from "vitest";

import pinRestingStatus from "@navigate/pinRestingStatus";

describe("pinRestingStatus", () => {
  it("answers the same for a resting screen whatever navigation runs above it", () => {
    expect(pinRestingStatus("PUSHING", true)).toBe(pinRestingStatus("POPPING", true));
    expect(pinRestingStatus("PUSHING", false)).toBe("PUSHING");
  });
});
