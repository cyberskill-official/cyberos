// ux01-04-review-lows: the delivery screen named a run by a cut identifier ("run 1a2b3c4d"). A run in a sentence or an option is
// named by its kind and who recorded it, never by its identifier (REQ-UI-05 (4)).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { placedRun, runName, runOption, runPlaces } from "@/ui/outcomes";

const run = { id: "1".repeat(8) + "-0000-0000-0000-000000000000", kind: "clean-regeneration", recorded_by: "demo@example.test", output_commit: "a".repeat(40), assessment: null };

describe("a run on the delivery screen", () => {
  it("the delivery page numbers the runs of generated_scope.runs only, so a run of another output has no number (fifth review of D2, L-2)", () => {
    const page = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", "deliveries", "[deliveryId]", "page.tsx"), "utf8");
    expect(page).toContain("const i = runPlaces(s.generated_scope.runs)(r.id);");
    expect(page).not.toMatch(/runPlaces\(s\.generated_scope\.runs, s\.named_runs\)/);
  });
  it("is named by its kind and who recorded it, not by its identifier", () => {
    expect(runName(run)).toBe("clean-regeneration run recorded by demo@example.test");
    expect(runName(run)).not.toContain("11111111");
  });
  it("an offered run gives its place, output commit and assessment", () => {
    expect(runOption(run, 0)).toBe(`1. clean-regeneration run recorded by demo@example.test → ${"a".repeat(40)} (unassessed)`);
    expect(runOption({ ...run, output_commit: null, assessment: { verdict: "satisfied", assessor: "x", at: "t" } }, 1)).toBe("2. clean-regeneration run recorded by demo@example.test → no output commit (satisfied)");
  });
  it("one number for each run of a version, the same in every list (review R-2 of N2)", () => {
    const a = { id: "a" }, b = { id: "b" }, c = { id: "c" };
    const place = runPlaces([a, b], [b, c]);   // the version's runs, then a named run that is not among them
    expect([place("a"), place("b"), place("c")]).toEqual([0, 1, 2]);
    // the second run keeps number 2 in a list that holds it alone
    expect([b].map((r) => placedRun(run, place(r.id)))).toEqual(["2. clean-regeneration run recorded by demo@example.test"]);
    expect(runOption(run, place("c"))).toMatch(/^3\. /);
    // a run in none of the lists has no number, and its name stands alone (review L-1 of fb9de509f: as run_name gives it)
    expect(runPlaces([a, b])("c")).toBeNull();
    expect(placedRun(run, null)).toBe("clean-regeneration run recorded by demo@example.test");
    expect(runOption(run, null)).toMatch(/^clean-regeneration run recorded by /);
  });
});
