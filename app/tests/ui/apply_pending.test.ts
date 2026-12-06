// REC-AUDIT-004 F-090 residual: the database refuses a second apply of one proposal (audit4_locks, audit4_races), but the button
// stayed enabled while an apply was in flight, so a double click proposed twice on one base version and the second apply
// recorded a conflict version. The button is off while an apply is pending.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyDisabled } from "@/ui/outcomes";

describe("Apply to draft is off while an apply is pending (audit4-F090 residual)", () => {
  it("pending or an empty proposal disables it; otherwise it is on", () => {
    expect(applyDisabled(true, '{"title":"x"}')).toBe(true);
    expect(applyDisabled(false, "  ")).toBe(true);
    expect(applyDisabled(false, '{"title":"x"}')).toBe(false);
  });
  it("the discovery screen sets the pending state around the apply and uses the rule for the button", () => {
    const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "discovery", "[conversationId]", "Discovery.tsx"), "utf8");
    expect(src).toMatch(/setApplying\(true\);\s*try \{ await proposeAndApply\(content\); \} finally \{ setApplying\(false\); \}/);
    expect(src).toMatch(/<button disabled=\{busy \|\| applyDisabled\(applying, proposal\)\} onClick=\{\(\) => void applyProposal\(\)\}[^>]*>Apply to draft</);   // also off while the area is busy (REC-AUDIT-006 UI-1)
  });
});
