// sm-audit-lows, class 2 (DEC-248 clause 1): a revision's status is shown in words from one declaration, which equals the check
// constraint of package_revisions, and no screen shows the stored value.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { REVISION_STATUSES, REVISION_STATUS_TEXT, revisionStatusText } from "@/ui/revisionStatus";

const app = join(__dirname, "../..");
describe("the words of a revision's status", () => {
  it("cover the values that the database allows, no two alike", () => {
    const check = /package_revisions_status_check CHECK \(\(status = ANY \(ARRAY\[([^\]]+)\]/.exec(readFileSync(join(app, "supabase/schema.snapshot.sql"), "utf8"))![1];
    expect([...check.matchAll(/'([a-z]+)'/g)].map((m) => m[1])).toEqual([...REVISION_STATUSES]);
    expect(new Set(Object.values(REVISION_STATUS_TEXT)).size).toBe(REVISION_STATUSES.length);
    expect(revisionStatusText("toString")).toBe("toString");   // no value of the object's prototype
  });
  it("each package screen that shows a status uses them", () => {
    const pkg = join(app, "src/app/projects/[projectId]/packages/[packageId]");
    for (const f of ["page.tsx", "RevisionForm.tsx", "revisions/[revisionId]/page.tsx"]) {
      const src = readFileSync(join(pkg, f), "utf8");
      expect(src, f).toContain("revisionStatusText(");
      expect(src, f).not.toMatch(/[>(]\{(?:r|v\.revision)\.status\}/);
    }
    // the example shows the words of the real screens (review of N2b, L-6)
    const example = readFileSync(join(app, "src/ui/ExampleView.tsx"), "utf8");
    expect(example.match(/revisionStatusText\(r\.status\)/g)).toHaveLength(3);
    expect(example).not.toMatch(/\{r\.status\}|=> r\.status\b/);
  });
  it("no screen gives the stored status to the badge of a decision: the badge names the decision (review 2 of N2b, L-1)", () => {
    const files = readdirSync(join(app, "src"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));
    const badges = files.flatMap((f) => [...readFileSync(join(app, "src", f), "utf8").matchAll(/<(?:OverrideBadge|GodBadges)[^>]*/g)].map((m) => `${f}: ${m[0]}`));
    expect(badges.length).toBeGreaterThan(4);
    expect(badges.filter((b) => /decision=\{[^}]*\.status\b/.test(b))).toEqual([]);
  });
});
