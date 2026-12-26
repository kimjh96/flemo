// @vitest-environment node
import { describe, expect, it } from "vitest";

import resolveInitialLocation from "@history/resolveInitialLocation";

import createNavigateStore from "@navigate/store";

import isServer from "@utils/isServer";

import { resolveMorphLayer } from "@morph/morphLayer";
import { insertMorphRules } from "@morph/morphSheet";
import { headSeconds } from "@morph/morphSide";

import { resolvePartLayer } from "@screen/partLayer";

// Runs in node, where `document` really is missing, instead of jsdom with the
// global taken away: a server render meets exactly this.
describe("without a document", () => {
  it("knows it is on the server", () => {
    expect(isServer()).toBe(true);
  });

  it("seeds a root browser Router from initPath, having no live location", () => {
    expect(
      resolveInitialLocation({
        initPath: "/playground/1?code=x",
        nested: false,
        memory: false,
        browserDriver: null
      })
    ).toEqual({ pathname: "/playground/1", search: "?code=x" });
  });

  it("has nowhere to stage a morph or a part", () => {
    expect(resolveMorphLayer(createNavigateStore())).toBeNull();
    expect(resolvePartLayer(createNavigateStore())).toBeNull();
  });

  it("waits for no morph head", () => {
    expect(headSeconds("PUSHING")).toBe(0);
  });

  it("hands back a no-op disposer for morph rules", () => {
    // SSR renders a morph's markup and stages no transition, so the sheet is
    // never reached, but the disposer is still called on unmount.
    expect(() =>
      insertMorphRules(["@keyframes flemo-morph-f { from { opacity: 0 } }"])()
    ).not.toThrow();
  });
});
