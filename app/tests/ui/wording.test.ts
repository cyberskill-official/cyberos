// T-UX01-02 (plan §6 row 70, first part; REQ-UI-05, AC-70): the wording rules of e2e/support/wording.ts applied to the text
// the screens' source writes — headings (h1 to h6 and the title of a Panel), button names, and prose literals outside a
// <details> body — with the glossary of src/ui/terms.ts. The screens before the UX round break the rules in many places: each
// file's count of findings is declared below and must match exactly, so a new finding fails and a fixed one lowers the count
// here. T-UX01-09 leaves no exception. Self-test: seeded headings, buttons and text that break each rule are found, and their
// clean counterparts pass. AC-55's own check (plain_language.test.ts) is unchanged.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { wordingProblems } from "../../e2e/support/wording";
import { replacedTerms } from "@/ui/terms";

const SRC = fileURLToPath(new URL("../../src", import.meta.url));
function screenFiles(dir: string): string[] {
  return readdirSync(dir).sort().flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "api" || n === "auth" ? [] : screenFiles(p);
    return /\.tsx?$/.test(n) && !/route\.ts$/.test(n) ? [p] : [];
  });
}
const tagOf = (p: ts.Node) => (ts.isJsxElement(p) ? p.openingElement.tagName.getText() : ts.isJsxSelfClosingElement(p) ? p.tagName.getText() : null);
const insideDetails = (n: ts.Node): boolean => {
  for (let p: ts.Node | undefined = n.parent; p; p = p.parent) { if (tagOf(p) === "summary") return false; if (tagOf(p) === "details") return true; }
  return false;
};
/** The text of a JSX element a person reads: its JSX text and literal strings; a computed value is left out. */
function staticText(n: ts.Node): string {
  const parts: string[] = [];
  const visit = (x: ts.Node) => {
    if (ts.isJsxText(x)) parts.push(x.text);
    else if (ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x) || ts.isTemplateHead(x) || ts.isTemplateMiddle(x) || ts.isTemplateTail(x)) {
      if (!ts.isJsxAttribute(x.parent)) parts.push(x.text);
    } else ts.forEachChild(x, visit);
  };
  ts.forEachChild(n, visit);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
const attr = (el: ts.JsxOpeningLikeElement, name: string) => {
  const a = el.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === name) as ts.JsxAttribute | undefined;
  if (!a?.initializer) return null;
  return ts.isStringLiteral(a.initializer) ? a.initializer.text : ts.isJsxExpression(a.initializer) && a.initializer.expression ? staticText(a.initializer) || null : null;
};

const NOT_SHOWN = /^console\.|\.(select|rpc|from|eq|is|order)$|^Error$/;
const notShown = (n: ts.Node): boolean => {
  for (let p: ts.Node | undefined = n.parent; p && !ts.isBlock(p) && !ts.isSourceFile(p); p = p.parent)
    if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && NOT_SHOWN.test(p.expression.getText())) return true;
  return false;
};
/** Every finding of the wording rules in one module, as "file:line: finding". */
function sourceFindings(file: string, text: string): string[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const add = (n: ts.Node, found: string[]) => { for (const f of found) out.push(`${relative(SRC, file)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: ${f}`); };
  const visit = (n: ts.Node) => {
    const el = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
    const tag = el?.tagName.getText();
    if (el && tag && /^h[1-6]$/.test(tag) && ts.isJsxElement(n)) { const h = staticText(n); if (h) add(n, wordingProblems({ headings: [h], buttons: [], text: "" })); }
    else if (el && tag && /Panel$|^OverrideList$/.test(tag)) { const t = attr(el, "title"); if (t) add(n, wordingProblems({ headings: [t], buttons: [], text: "" })); }
    else if (el && tag === "button") {
      const b = (ts.isJsxElement(n) ? staticText(n) : "") || attr(el, "aria-label");   // the visible name first, as the page check reads it
      if (b) add(n, wordingProblems({ headings: [], buttons: [b], text: "" }));
    }
    // prose: JSX text, and literals with a space that are not an object key, a module specifier, a log line or a database
    // column list (console.*, .select(), .rpc(), new Error(): never on a screen)
    let s: string | null = null;
    if (ts.isJsxText(n)) s = n.text;
    else if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) && /\s/.test(n.text.trim())
      && !ts.isImportDeclaration(n.parent) && !(ts.isPropertyAssignment(n.parent) && n.parent.name === n) && !notShown(n)) s = n.text;
    if (s !== null && s.trim() && !insideDetails(n)) add(n, wordingProblems({ headings: [], buttons: [], text: s }));
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return [...new Set(out)];
}

// the glossary itself names the replaced words
const files = [...screenFiles(join(SRC, "app")), ...screenFiles(join(SRC, "ui"))].filter((f) => !f.endsWith(join("ui", "terms.ts")));

const counts = () => {
  const c: Record<string, number> = {};
  for (const f of files) { const n = sourceFindings(f, readFileSync(f, "utf8")).length; if (n) c[relative(SRC, f)] = n; }
  return c;
};

/** Findings per file on the screens before the UX round (T-UX01-02); each screen task lowers its files' counts, T-UX01-09 to none. */
const EXCEPTIONS: Record<string, number> = {
  "app/admin/AdminActions.tsx": 3,
  "app/admin/page.tsx": 11,
  "app/devices/DeviceActions.tsx": 2,
  "app/devices/page.tsx": 2,
  "app/page.tsx": 5,
  "app/projects/[projectId]/AdapterSettings.tsx": 2,
  "app/projects/[projectId]/ProfileSettings.tsx": 2,
  "app/projects/[projectId]/capabilities/CapabilityActions.tsx": 1,
  "app/projects/[projectId]/capabilities/page.tsx": 7,
  "app/projects/[projectId]/coverage/CoverageActions.tsx": 2,
  "app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx": 3,
  "app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx": 5,
  "app/projects/[projectId]/drafts/[draftId]/ConflictState.tsx": 3,
  "app/projects/[projectId]/packages/[packageId]/HandoffPanel.tsx": 2,
  "app/projects/[projectId]/packages/[packageId]/PackageActions.tsx": 8,
  "app/projects/[projectId]/packages/[packageId]/RevisionForm.tsx": 2,
  "app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ReviewActions.tsx": 7,
  "app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page.tsx": 11,
  "app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm.tsx": 6,
  "app/projects/[projectId]/packages/[packageId]/deliveries/new/page.tsx": 3,
  "app/projects/[projectId]/packages/[packageId]/page.tsx": 13,
  "app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/ProjectionsPanel.tsx": 2,
  "app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx": 18,
  "app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page.tsx": 4,
  "app/projects/[projectId]/page.tsx": 2,
  "ui/Shell.tsx": 2,
  "ui/TraceView.tsx": 1,
  "ui/attestation.ts": 1,
  "ui/refusal.tsx": 1,
};

describe("wording on the source (AC-70)", () => {
  it("scans the screen modules", () => expect(files.length).toBeGreaterThan(20));
  it("the findings per file are exactly the declared exceptions", () => {
    expect(counts()).toEqual(EXCEPTIONS);
  });
});

describe("wording rules self-test (seeded)", () => {
  it("each rule finds its seeded case", () => {
    expect(wordingProblems({ headings: ["Revisions (immutable; every edit is new)"], buttons: [], text: "" })).toEqual([
      'heading of more than five words: "Revisions (immutable; every edit is new)"', 'heading with a parenthesis: "Revisions (immutable; every edit is new)"']);
    expect(wordingProblems({ headings: [], buttons: ["Declare"], text: "" })).toEqual(['button named by one word: "Declare"']);
    expect(wordingProblems({ headings: [], buttons: [], text: "digest 3f2a9c81d0e4b7aa" })).toEqual(['fingerprint outside detail: "3f2a9c81d0e4b7aa"', 'replaced term: "digest"']);
    expect(wordingProblems({ headings: [], buttons: [], text: "record 0b6f1c3e-1a2b-4c3d-8e9f-0a1b2c3d4e5f" })).toEqual(['record identifier outside detail: "0b6f1c3e-1a2b-4c3d-8e9f-0a1b2c3d4e5f"']);
    expect(wordingProblems({ headings: [], buttons: [], text: "Attested at tier T2" })).toEqual(['tier code outside detail: "T2"']);
    expect(wordingProblems({ headings: [], buttons: [], text: "last action: mark_ready" })).toEqual(['operation name outside detail: "mark_ready"']);
    expect(wordingProblems({ headings: ["Where you left off"], buttons: [], text: "Ask S. Ready for your Gate 1 decision" })).toEqual(['replaced term: "Where you left off"', 'replaced term: "S"', 'replaced term: "Gate 1"']);
    expect(replacedTerms("Organization administration · Workstation connections · two digests")).toEqual(["digest", "Workstation connections", "Organization administration"]);
    expect(replacedTerms("Decided at plan approval (gate 1).")).toEqual([]);
  });
  it("the clean counterparts pass", () => {
    expect(wordingProblems({ headings: ["My work", "Plan approval"], buttons: ["Save", "Approve this plan", "Accept this delivery"],
      text: "Waiting for Plan approval (Gate 1) and Delivery acceptance (Gate 2). External work: allowed. Ask the organization owner. It's Sam's turn." })).toEqual([]);
    expect(replacedTerms("Plan approval (Gate 1)")).toEqual([]);
  });
  it("the source scan reads headings, Panel titles, buttons and prose, and skips a <details> body", () => {
    const src = `const a = <><h2>Gate 1 decision for this revision now</h2><Panel title="Authorization (approver only)">x</Panel>
      <button onClick={f}>Declare</button><button aria-label="Revoke the attestation">Revoke</button>
      <p>digest {sha}</p><details><summary>More</summary>digest 3f2a9c81d0e4b7aa</details></>;
      const k = { "Gate 1": 1 };`;
    expect(sourceFindings(join(SRC, "x.tsx"), src).map((x) => x.replace(/^x\.tsx:\d+: /, ""))).toEqual([
      'heading of more than five words: "Gate 1 decision for this revision now"', 'replaced term: "Gate 1"',
      'heading with a parenthesis: "Authorization (approver only)"', 'replaced term: "Authorization"',
      'button named by one word: "Declare"', 'button named by one word: "Revoke"', 'replaced term: "digest"']);
  });
});
