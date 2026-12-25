// @vitest-environment node
import { describe, expect, it } from "vitest";

import { attachDevtoolsHud } from "../hud";
import { attachDevtoolsPanel } from "../panel";
import { attachTransitionRecorder } from "../recorder";
import { attachTripwires } from "../tripwires";

// Runs in node, where `document` really is missing, instead of jsdom with the
// global taken away: a server render meets exactly this.
describe("without a document", () => {
  it("hands back a readout and a panel that detach quietly", () => {
    expect(() => attachDevtoolsHud().detach()).not.toThrow();
    expect(() => attachDevtoolsPanel().detach()).not.toThrow();
  });

  it("hands back a recorder that says why its report is empty", () => {
    const recorder = attachTransitionRecorder();
    const report = recorder.report();
    expect(report.transitions).toEqual([]);
    expect(report.overrides.warnings).toContainEqual(expect.stringContaining("no DOM available"));
    expect(() => recorder.detach()).not.toThrow();
  });

  it("hands back tripwires that saw nothing", () => {
    const tripwires = attachTripwires({ onHit: () => {}, onAnimationStart: () => {} });
    expect(tripwires.sawAnimationEvent()).toBe(false);
    expect(tripwires.inputBetween(0, 1)).toEqual({ trusted: 0, synthetic: 0, pointerTypes: [] });
    expect(() => tripwires.detach()).not.toThrow();
  });
});
