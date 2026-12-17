// ux01-04-review-lows: the delivery screen named a run by a cut identifier ("run 1a2b3c4d"). A run in a sentence or an option is
// named by its kind and who recorded it, never by its identifier (REQ-UI-05 (4)).
import { describe, it, expect } from "vitest";
import { runName, runOption } from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ReviewActions";

const run = { id: "1".repeat(8) + "-0000-0000-0000-000000000000", kind: "clean-regeneration", recorded_by: "demo@example.test", output_commit: "a".repeat(40), assessment: null };

describe("a run on the delivery screen", () => {
  it("is named by its kind and who recorded it, not by its identifier", () => {
    expect(runName(run)).toBe("clean-regeneration run recorded by demo@example.test");
    expect(runName(run)).not.toContain("11111111");
  });
  it("an offered run gives its place, output commit and assessment", () => {
    expect(runOption(run, 0)).toBe(`1. clean-regeneration run recorded by demo@example.test → ${"a".repeat(40)} (unassessed)`);
    expect(runOption({ ...run, output_commit: null, assessment: { verdict: "satisfied", assessor: "x", at: "t" } }, 1)).toBe("2. clean-regeneration run recorded by demo@example.test → no output commit (satisfied)");
  });
});
