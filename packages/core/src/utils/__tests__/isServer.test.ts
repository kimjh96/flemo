import { describe, expect, it } from "vitest";

import isServer from "@utils/isServer";

describe("isServer", () => {
  it("is false where there is a document", () => {
    expect(isServer()).toBe(false);
  });
});
