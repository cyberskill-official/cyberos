// ux01-walk-lows, the spacing nits of PRG-2227, as the local walk shots of N2 showed them: a folded fingerprint touched the word
// before it, wrapped controls in a sentence touched each other, and the revision's review form stacked its fields with no gap.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = join(__dirname, "..", "..", "src");
const css = readFileSync(join(SRC, "app", "globals.css"), "utf8");

describe("the spacing of the main walk's screens (ux01-walk-lows)", () => {
  it("a folded fingerprint stands apart, wrapped controls keep a gap, stacked fields keep one gap", () => {
    expect(css).toContain("details.app-inline-block { margin-inline-start: 0.25em; }");
    expect(css).toContain("p > :is(input, select, textarea, button) { margin-block: var(--space-1); }");
    expect(css).toContain(".app-fields { display: grid; gap: var(--space-2); justify-items: start; }");
    expect(css).toContain(".action-status:has([data-action-message]) { margin-block: var(--space-2); }");
    expect(css).toMatch(/\.app-frame \{[^}]*padding: var\(--space-3\) 0; \}/);   // lines up with the page; the body pads both
  });
  it("the Assess column is one stack of fields and its rationale field fills the column (review of N2: the cut placeholder)", () => {
    expect(css).toContain(".app-w-fill { width: 100%; }");
    const src = readFileSync(join(SRC, "app", "projects", "[projectId]", "packages", "[packageId]", "deliveries", "[deliveryId]", "CriterionTable.tsx"), "utf8");
    expect(src).toContain('placeholder="rationale against the evidence" className="app-w-fill"');
    expect(src).toContain('<div className="app-fields">');
  });
  it("a button of several lines has vertical padding (review L-6 of N2)", () => {
    expect(css).toMatch(/button:not\(\.cs-button\) \{[^}]*padding: var\(--space-1\) var\(--space-4\);/);
  });
  it("the revision's review form is one stack of fields, with no line breaks between them", () => {
    const src = readFileSync(join(SRC, "app", "projects", "[projectId]", "packages", "[packageId]", "revisions", "[revisionId]", "RevisionActions.tsx"), "utf8");
    const form = src.slice(src.indexOf("{canReview && <div className=\"app-fields\">"), src.indexOf(">Record review</button></div>}"));
    expect(form.length).toBeGreaterThan(0);
    expect(form).not.toMatch(/<br \/><label>|<\/label><br \/>/);
  });
});
