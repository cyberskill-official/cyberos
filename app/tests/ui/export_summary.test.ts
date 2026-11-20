// REC-AUDIT-004 F-060: an export listed nothing about what it contained; the manifest's completeness block never reached a screen.
// Spec section 13 row 8: scope, completeness and missing objects listed, with the warning that external copies cannot be recalled
// (REQ-J04-02, AC-23). The export controls state the warning and scope before, and the summary of the manifest after.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { ExportSummary, EXPORT_WARNING } from "@/ui/ExportSummary";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const MISSING = "2".repeat(64);
const manifest = { kind: "task-bundle", project: { id: "p", name: "First project" }, export: { scope: { revisionId: "r1", taskIds: ["T-1"] } },
  attachments: [{ sha256: "1".repeat(64), path: "objects/1", size: 10, present: true }, { sha256: MISSING, path: "objects/2", size: null, present: false }],
  completeness: { complete: false, missing: [MISSING], externalOnly: ["https://github.com/x/y"] } };

describe("export shows scope, completeness and missing objects (audit4-F060)", () => {
  it("lists kind, scope, completeness, each missing object and external-only reference, with the recall warning", () => {
    const html = renderToStaticMarkup(ExportSummary({ manifest, exportId: "e1" }));
    expect(html).toContain("task-bundle");
    expect(html).toContain("revisionId: r1");
    expect(html).toMatch(/Complete: <strong>no<\/strong>/);
    expect(html).toContain("Attachments: 1 present, 1 missing");
    expect(html).toContain(MISSING);
    expect(html).toContain("https://github.com/x/y");
    expect(html).toContain(EXPORT_WARNING);
    // identifiers and fingerprints render, folded (F-UX-04, AC-70)
    expect(html).toContain('<details class="app-inline-block"><summary>export record</summary><code>e1</code></details>');
    expect(html).toContain('<summary>as listed in the manifest</summary><code>revisionId: r1; taskIds: T-1</code>');
    expect(html).toMatch(new RegExp(`<details><summary>Missing objects: 1 [^<]*</summary><ul><li><code>${MISSING}</code>`));
  });
  it("a complete export says so and lists no missing object", () => {
    const html = renderToStaticMarkup(ExportSummary({ manifest: { ...manifest, attachments: [], completeness: { complete: true, missing: [], externalOnly: [] } }, exportId: "e2" }));
    expect(html).toMatch(/Complete: <strong>yes<\/strong>/);
    expect(html).toContain("Missing objects: none");
  });
});
