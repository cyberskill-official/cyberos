// e2ebase-review-lows item 2: a verdict was "accept" on four screens and "ACCEPTED" on the delivery screen. One word per verdict,
// declared once (ui/verdict.ts) and held to the values decisions.verdict allows (schema snapshot).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { VERDICTS, verdictText } from "@/ui/verdict";

describe("a gate verdict as shown", () => {
  it("the declared verdicts are those of the decisions.verdict check constraint", () => {
    const snap = readFileSync(new URL("../../supabase/schema.snapshot.sql", import.meta.url), "utf8");
    const m = /CONSTRAINT decisions_verdict_check CHECK \(\(verdict = ANY \(ARRAY\[([^\]]+)\]\)\)\)/.exec(snap);
    expect(m).not.toBeNull();
    expect([...m![1].matchAll(/'([a-z]+)'::text/g)].map((x) => x[1]).sort()).toEqual([...VERDICTS].sort());
  });
  it("each verdict has one word on every screen", () => {
    expect(VERDICTS.map(verdictText)).toEqual(["APPROVED", "ACCEPTED", "REJECTED"]);
    expect(verdictText("other")).toBe("OTHER");
  });
  it("no screen shows the stored verdict as it is", () => {
    for (const f of ["src/ui/TraceView.tsx", "src/app/projects/[projectId]/packages/[packageId]/page.tsx",
      "src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx",
      "src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page.tsx"]) {
      const src = readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
      expect(src, f).not.toMatch(/\{(?:d|decided|s\.decision)\.verdict\}/);
      expect(src, f).not.toMatch(/: ACCEPTED/);
    }
  });
});
