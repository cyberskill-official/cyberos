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
import { NOT_A_USE, termLinkProblems, wordingProblems } from "../../e2e/support/wording";
import { SHOWN_VALUE_ATTR, replacedTerms, termUses } from "@/ui/terms";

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
  for (let p: ts.Node | undefined = n.parent; p; p = p.parent) { if (tagOf(p) === "summary") return false;
    // the body of a <details open> is on the screen (ux01-evidence-nb NB-3), so the scan goes on to what holds it
    if (tagOf(p) === "details" && !(ts.isJsxElement(p) && p.openingElement.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText() === "open" && !a.initializer))) return true; }
  return false;
};
const FALLBACK = [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken];
const isText = (e: ts.Node) => ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isTemplateExpression(e);
/** `value ?? "text"` and `value || "text"`: a person can read the text of the fallback (NB-3). */
const fallbackText = (e: ts.Expression) => ts.isBinaryExpression(e) && FALLBACK.includes(e.operatorToken.kind) && isText(e.right);
/** A literal that a JSX child shows by itself, also through a choice, a condition or a fallback: read whatever its length (NB-3). */
const shownLiteral = (n: ts.Node): boolean => {
  for (let c = n, p = n.parent; p; c = p, p = p.parent) {
    if (ts.isJsxExpression(p)) return !ts.isJsxAttribute(p.parent);
    if (!(ts.isParenthesizedExpression(p) || (ts.isConditionalExpression(p) && c !== p.condition)
      || (ts.isBinaryExpression(p) && c === p.right && [...FALLBACK, ts.SyntaxKind.AmpersandAmpersandToken].includes(p.operatorToken.kind)))) return false;
  }
  return false;
};
/** A computed value a person reads as one word (a name, a number): anything but a literal, markup or a choice between literals. */
const computed = (e: ts.Expression) => !(ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isTemplateExpression(e) || ts.isConditionalExpression(e)
  || ts.isJsxElement(e) || ts.isJsxFragment(e) || ts.isJsxSelfClosingElement(e) || ts.isParenthesizedExpression(e) || (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) || fallbackText(e));
/** A template literal as one text, each computed part a word (its pieces are not read apart). */
const templateText = (t: ts.TemplateExpression) => [t.head.text, ...t.templateSpans.flatMap((sp) => ["value", sp.literal.text])].join("");
/** The text of a JSX element a person reads: its JSX text and literal strings; a computed value is left out. */
function staticText(n: ts.Node): string {
  const parts: string[] = [];
  const visit = (x: ts.Node) => {
    if (ts.isJsxText(x)) parts.push(x.text);
    else if (ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x) || ts.isTemplateHead(x) || ts.isTemplateMiddle(x) || ts.isTemplateTail(x)) {
      if (!ts.isJsxAttribute(x.parent)) parts.push(x.text);
    } else if ((ts.isJsxExpression(x) && x.expression && computed(x.expression)) || (ts.isTemplateSpan(x) && computed(x.expression))) {
      parts.push("value"); if (ts.isTemplateSpan(x)) parts.push(x.literal.text);   // a computed name or number counts as one word
    } else ts.forEachChild(x, visit);
  };
  if (ts.isJsxElement(n)) n.children.forEach(visit); else ts.forEachChild(n, visit);   // an element's children, never its attributes
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
/** Each name that a button can show: a choice between two texts gives one name for each side, and each side is read alone. */
function buttonNames(n: ts.JsxElement): string[] {
  const choices: ts.ConditionalExpression[] = [];
  const find = (x: ts.Node) => { if (ts.isConditionalExpression(x)) choices.push(x); else ts.forEachChild(x, find); };
  n.children.forEach(find);
  if (choices.length === 0) return [staticText(n)];
  const sides = (e: ts.Expression): string[] => ts.isParenthesizedExpression(e) ? sides(e.expression) : ts.isConditionalExpression(e) ? [...sides(e.whenTrue), ...sides(e.whenFalse)]
    : [ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) ? e.text : ts.isTemplateExpression(e) ? templateText(e) : computed(e) ? "value" : staticText(e)];
  const others = n.children.filter((c) => !choices.some((x) => x.pos >= c.pos && x.end <= c.end)).map((c) => (ts.isJsxText(c) ? c.text : ts.isJsxExpression(c) ? "value" : staticText(c))).join(" ");
  return choices.flatMap(sides).map((s) => `${others} ${s}`.replace(/\s+/g, " ").trim());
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
/** Not read as visible text: an aria-label outside a button (an input's name; the page check reads visible text) and a request's address. */
const unread = (n: ts.Node): boolean => {
  const p = ts.isJsxExpression(n.parent) ? n.parent.parent : n.parent;
  if (ts.isJsxAttribute(p) && p.name.getText() === "aria-label") { const el = p.parent.parent; return !(ts.isJsxOpeningElement(el) || ts.isJsxSelfClosingElement(el)) || el.tagName.getText() !== "button"; }
  return ts.isStringLiteral(n) && n.text.startsWith("/");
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
      const shown = ts.isJsxElement(n) ? buttonNames(n).filter(Boolean) : []; const label = attr(el, "aria-label");   // the visible name first, as the page check reads it
      for (const b of shown.length ? shown : label ? [label] : []) add(n, wordingProblems({ headings: [], buttons: [b], text: "" }));
    }
    // prose: JSX text, and literals with a space that are not an object key, a module specifier, a log line or a database
    // column list (console.*, .select(), .rpc(), new Error(): never on a screen)
    let s: string | null = null;
    if (ts.isTemplateExpression(n)) {   // read whole, then not again piece by piece
      const t = templateText(n);
      if (/\s/.test(t.trim()) && !notShown(n) && !unread(n) && !insideDetails(n)) add(n, wordingProblems({ headings: [], buttons: [], text: t }));
      n.templateSpans.forEach((sp) => ts.forEachChild(sp.expression, visit)); return;
    }
    if (ts.isJsxText(n)) s = n.text;
    else if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && (/\s/.test(n.text.trim()) || shownLiteral(n))
      && !ts.isImportDeclaration(n.parent) && !(ts.isPropertyAssignment(n.parent) && n.parent.name === n) && !notShown(n) && !unread(n)) s = n.text;
    if (s !== null && s.trim() && !insideDetails(n)) add(n, wordingProblems({ headings: [], buttons: [], text: s }));
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return [...new Set(out)];
}

/** The first use of each glossary term in one module's JSX text, in source order, that is not inside a <Term> for it (REQ-DAY-08;
 *  T-DAY01-07): the rule of e2e/support/wording.ts (termUses, NOT_A_USE) on the source, where a <Term> renders the help link. Text
 *  inside a <Link>, an element of NOT_A_USE, a value element or a <details> body is not a use, as on the page. */
function sourceTermFindings(file: string, text: string): string[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const seen = new Map<string, number | null>();   // term → the line of an unlinked first use, null when linked
  const skip = new Set([...NOT_A_USE, "Link"]);
  const visit = (n: ts.Node) => {
    if (ts.isJsxText(n) && !insideDetails(n)) {
      let term: string | null = null; let skipped = false;
      for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
        const el = ts.isJsxElement(p) ? p.openingElement : null; const tag = el?.tagName.getText();
        if (!el || !tag) continue;
        if (tag === "Term") { term = attr(el, "term") ?? staticText(p); break; }
        if (skip.has(tag) || el.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText() === SHOWN_VALUE_ATTR)) { skipped = true; break; }
      }
      // a <Term> is a use of its term whatever words it shows ("plan approval" for "Plan approval (Gate 1)")
      if (term && !seen.has(term)) seen.set(term, null);
      if (!skipped) for (const t of termUses(n.text)) if (!seen.has(t)) seen.set(t, t === term ? null : sf.getLineAndCharacterOfPosition(n.getStart()).line + 1);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return [...seen].filter(([, line]) => line !== null).map(([t, line]) => `${relative(SRC, file)}:${line}: first use of "${t}" is not a <Term>`);
}

// the glossary itself names the replaced words
const files = [...screenFiles(join(SRC, "app")), ...screenFiles(join(SRC, "ui"))].filter((f) => !f.endsWith(join("ui", "terms.ts")));

const counts = () => {
  const c: Record<string, number> = {};
  for (const f of files) { const n = sourceFindings(f, readFileSync(f, "utf8")).length; if (n) c[relative(SRC, f)] = n; }
  return c;
};

/** Findings per file (T-UX01-02 declared the screens' before counts; the screen tasks lowered them; T-UX01-09 leaves one, below). */
// T-DAY01-09 (DEC-314, Q5; AC-83): the held words are replaced with the tests that pinned them; no exception is kept
const EXCEPTIONS: Record<string, number> = {};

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
    // the possessive of the role letter is the role letter (ux01-02 review); a word that ends in 's is not
    expect(replacedTerms("Ask for S's approval")).toEqual(["S"]);
    expect(replacedTerms("Ask for S’s approval")).toEqual(["S"]);
    expect(replacedTerms("It's Sam's turn. SS and S-1 stay.")).toEqual([]);
  });
  it("the source scan reads headings, Panel titles, buttons and prose, and skips a <details> body", () => {
    const src = `const a = <><h2>Gate 1 decision for this revision now</h2><Panel title="Authorization history (approver only)">x</Panel>
      <button onClick={f}>Declare</button><button aria-label="Revoke the attestation">Revoke</button>
      <p>digest {sha}</p><details><summary>More</summary>digest 3f2a9c81d0e4b7aa</details></>;
      const k = { "Gate 1": 1 };`;
    expect(sourceFindings(join(SRC, "x.tsx"), src).map((x) => x.replace(/^x\.tsx:\d+: /, ""))).toEqual([
      'heading of more than five words: "Gate 1 decision for this revision now"', 'replaced term: "Gate 1"',
      'heading with a parenthesis: "Authorization history (approver only)"', 'replaced term: "Authorization history"',
      'button named by one word: "Declare"', 'button named by one word: "Revoke"', 'replaced term: "digest"']);
  });
  it("the source scan reads a fallback, a literal of one word and the body of an open <details> (ux01-evidence-nb NB-3)", () => {
    const found = (jsx: string) => sourceFindings(join(SRC, "x.tsx"), `const a = <>${jsx}</>;`).map((x) => x.replace(/^x\.tsx:\d+: /, ""));
    expect(found(`<h2>{name ?? "digest"}</h2>`)).toEqual(['replaced term: "digest"']);
    expect(found(`<h2>{name ?? "No name (yet)"}</h2>`)).toEqual(['heading with a parenthesis: "No name (yet)"']);   // a heading's own rules read it too
    expect(found(`<p>{open ? "digest" : "closed"}</p>`)).toEqual(['replaced term: "digest"']);
    expect(found(`<p>{open && "digest"}</p>`)).toEqual(['replaced term: "digest"']);
    expect(found(`<details open><summary>More</summary>digest</details>`)).toEqual(['replaced term: "digest"']);
    // not on the screen: a compared value, a property, an attribute; and a name with a computed fallback is one word
    expect(found(`<p>{kind === "digest" ? "closed" : label("digest")}</p><input name={"digest"} /><details open={x}>digest</details>`)).toEqual([]);
    expect(found(`<button>Enable {NAMES[x] ?? x}</button><button>Enable {x ?? "it"}</button>`)).toEqual([]);
  });
});

describe("a button with a choice of names (AC-70)", () => {
  it("each name of the choice is read alone", () => {
    const names = (src: string) => sourceFindings(join(SRC, "x.tsx"), `const a = ${src};`).map((x) => x.replace(/^x\.tsx:\d+: /, ""));
    expect(names(`<button>{a ? "Get the text again" : "Send"}</button>`)).toEqual(['button named by one word: "Send"']);
    expect(names(`<button>{a ? "Save" : b === "x" ? "Declare" : "Revoke"}</button>`)).toEqual(['button named by one word: "Declare"', 'button named by one word: "Revoke"']);
    expect(names(`<button>{a ? "Pause" : "Start"} the fetch</button>`)).toEqual([]);
  });
});

describe("a term's first use links to help (REQ-DAY-08, plan §6 row DAY-02)", () => {
  const screens = files.filter((f) => f.startsWith(join(SRC, "app")) && f.endsWith(".tsx"));
  it("on every screen module of src/app, the first use of each glossary term is a <Term>", () => {
    expect(screens.flatMap((f) => sourceTermFindings(f, readFileSync(f, "utf8")))).toEqual([]);
  });
  it("seeded: an unlinked first use is found; a linked one, a later use, a heading, a button, a link and a details body are not", () => {
    const src = `const a = <><h1>Package</h1><p>A Package waits. <Link href="/x">Draft</Link></p><button>Revision</button>
      <p>The <Term>Revision</Term> and its Revision.</p><details><summary>More</summary>Delivery</details>
      <p>Organization owner and <Term term="Plan approval (Gate 1)">plan approval</Term> then Plan approval (Gate 1).</p></>;`;
    expect(sourceTermFindings(join(SRC, "x.tsx"), src).map((x) => x.replace(/^x\.tsx:\d+: /, ""))).toEqual([
      'first use of "Package" is not a <Term>', 'first use of "Organization owner" is not a <Term>']);
  });
  it("seeded: the page rule names an unlinked first use; termUses reads a longer term before a shorter one, as written", () => {
    expect(wordingProblems({ headings: [], buttons: [], text: "", terms: [{ term: "Package", linked: true }, { term: "Draft", linked: false }] }))
      .toEqual(['first use of "Draft" is not a link to its help entry']);
    expect(termLinkProblems([{ term: "Package", linked: true }])).toEqual([]);
    expect(termUses("The Organization owner admits; a package and a Delivery acceptance (Gate 2) wait.")).toEqual(["Delivery acceptance (Gate 2)", "Organization owner"]);
    expect(termUses("My workstation and My work")).toEqual(["My workstation", "My work"]);
  });
});
