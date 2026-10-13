// C-37 review of the release-readiness branch: 0076 made out-of-scope work (AC-29) refused whatever override is cited, but the
// Gate 2 panel still counted it among the blockers a GOD override of C-12 stands in for, so it offered an acceptance the
// database refuses. The panel now separates scope blockers by the fixed ending scope_blockers writes; this test pins the two.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isScopeBlocker, SCOPE_BLOCKER_END } from "@/ui/outcomes";

describe("scope blockers are told apart from the ones a C-12 override stands in for (AC-29, 0076)", () => {
  it("the schema writes the ending the panel matches", () => {   // the snapshot holds the newest definition of scope_blockers
    const sql = readFileSync(join(__dirname, "..", "..", "supabase", "schema.snapshot.sql"), "utf8");
    expect(sql).toContain(`outside the approved revision''s tasks: ${SCOPE_BLOCKER_END}`);
  });
  it("a scope blocker is recognized; the evidence blockers are not", () => {
    expect(isScopeBlocker(`run 1 worked on task T-X, outside the approved revision's tasks: ${SCOPE_BLOCKER_END}`)).toBe(true);
    expect(isScopeBlocker("criterion AC-02 not yet assessed")).toBe(false);
    expect(isScopeBlocker("blocking finding F-1 open: out-of-scope work cannot satisfy acceptance (AC-29) was quoted")).toBe(false);
  });
  it("the Gate 2 panel requires no scope blocker before it enables acceptance, and offers C-12 for the other blockers only", () => {
    const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", "deliveries", "[deliveryId]", "ReviewActions.tsx"), "utf8");
    expect(src).toMatch(/const acceptable = changedUnits\.length > 0 && scope\.length === 0 &&/);
    expect(src).toMatch(/const evidenceOverride = evidence\.length \|\| gsUnproved \? last\("C-12"\)/);
  });
});
