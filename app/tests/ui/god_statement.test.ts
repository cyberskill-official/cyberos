// T-GOD02-03 deciding evidence, the screen part (plan §6 row GOD-02; spec SPEC v0.18 REQ-GOD-04, REQ-GOD-11, §13 "Statement of the
// risks"; DEC-248 clauses 4 and 5): the statement screen shows the text the database built, split at the five declared headings in
// their order, with its digest and the act's state as the server holds it, never computed on the page; its approver sees Approve and
// Cancel, which go through the shared action hook (busy until settled, one request id per intent, failure announced) and name the
// digest shown; a reader not concerned gets not found; a state that moved (stale, already decided) refreshes the page. Real page and
// view on PGlite. The screen as the walks read it (AC-55, AC-70; review round 1, H2): headings of five words or fewer, no
// fingerprint, record identifier, operation name, replaced term or rule identifier outside expandable detail or the statement's
// fingerprint, the value its approver approves.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import GodActPage from "@/app/god/acts/[actId]/page";
import { actStateMoved, approvedText, cancelledText } from "@/app/god/acts/[actId]/StatementActions";
import { ACT_STATE_TEXT, isActState, shownLines, statementSections } from "@/app/god/statement";
import { GOD_ACT_STATES, GOD_STATEMENT_PARTS, GOD_STATEMENT_TEXT } from "@/domain/god";
import { SHOWN_VALUE_ATTR, TERMS, termId, termUses } from "@/ui/terms";
import { NOT_A_USE, wordingProblems } from "../../e2e/support/wording";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const page = async (actId: string) => renderToStaticMarkup(await GodActPage({ params: Promise.resolve({ actId }) }));
const src = (p: string) => readFileSync(join(__dirname, "..", "..", "src", p), "utf8");
const unescape = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await state.db!.query<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;

let act: { act_id: string; statement: string; statement_sha256: string };
/** The page as a person sees it: a closed details counts for its summary only, a shown value is left out (as the walks read it). */
const onScreen = (html: string) => unescape(html.replace(new RegExp(`<(\\w+)[^>]*${SHOWN_VALUE_ATTR}="[^"]*"[^>]*>[\\s\\S]*?</\\1>`, "g"), " ")
  .replace(/<details(?![^>]*\sopen)[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>[\s\S]*?<\/details>/g, " $1 "));
/** The glossary terms the page uses, as pageTermUses (e2e/support/wording.ts) reads them in a browser, on the static markup: the
 *  first use of each term in the running text onScreen keeps, in document order, a link into help counting for the term it names and
 *  the other places where no link can stand (NOT_A_USE) left out (REQ-DAY-08, AC-70; review round 7, L3). */
const NOT_A_USE_TAGS = NOT_A_USE.filter((s) => /^[a-z0-9]+$/.test(s));
const pageTerms = (seen: string) => {
  let h = seen.replace(/<a\b[^>]*href="\/help(?:\?[^"#]*)?#term-([^"]+)"[^>]*>[\s\S]*?<\/a>/g, "\u0000$1\u0000");
  for (const t of NOT_A_USE_TAGS) h = h.replace(new RegExp(`<${t}\\b[^>]*>[\\s\\S]*?</${t}>`, "g"), " ");
  h = h.replace(/<(\w+)[^>]*role="(?:status|alert)"[^>]*>[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
  const out = new Map<string, boolean>();
  h.split("\u0000").forEach((part, i) => {
    if (i % 2 === 1) { const own = TERMS.find((x) => termId(x.term) === part)?.term; if (own && !out.has(own)) out.set(own, true); return; }
    for (const term of termUses(part)) if (!out.has(term)) out.set(term, false);
  });
  return [...out].map(([term, linked]) => ({ term, linked }));
};
const tags = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
/** AC-55: a rule or record identifier of the SDD process (tests/ui/plain_language.test.ts's pattern). */
const RULE_IDS = /\b(?:C|DEC|AC|U|D|F|J|T|PRG|ADR|LSN|SPEC|REV)-\d[\w-]*|\bREQ-[A-Z0-9][\w-]*|\bREC-[A-Z][\w-]*/g;

beforeAll(async () => {
  await boot(); as(U.stephen);
  const sub = (await state.db!.query<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [U.demo])).rows[0].s;
  act = await rpc("propose_god_act", ["grant_god", JSON.stringify(["C-26"]), "users", U.demo, sub, "{}", null, null, U.stephen, randomUUID()]);
}, 120_000);

describe("the statement screen (PGlite)", () => {
  it("shows the five parts in their declared order, the statement's own lines, its digest and the state the server holds", async () => {
    const html = unescape(await page(act.act_id));
    expect(html).toContain("<h1>Statement of the risks</h1>");
    const at = GOD_STATEMENT_PARTS.map((t) => html.indexOf(`data-statement-part="${t}"`));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const p of statementSections(act.statement).parts) for (const l of p.lines) expect(html).toContain(l.replace(/^- /, ""));
    expect(html).toContain(`<code data-shown-value="subject to approve" data-statement-digest="true">${act.statement_sha256}</code>`);
    expect(html).toContain(`data-act-state="proposed"`);
    expect(html).toContain(ACT_STATE_TEXT.proposed);
    expect(html).toContain(">Approve this statement and run the act</button>");
    expect(html).toContain(">Cancel the act</button>");
    expect(html).not.toContain("This statement lacks");
  });

  it("reads as the walks read a screen: short headings, no value, operation name, replaced term or rule identifier outside detail (AC-55, AC-70)", async () => {
    const pages = [await page(act.act_id)];
    // a delete's statement too, with its dependents, and an act with arguments
    const pkg = (await rpc("create_package", [state.project, "Statement wording", U.stephen, randomUUID()])).package_id;
    const sub = (await state.db!.query<{ s: string }>(`select god_subject_sha256('packages', $1) as s`, [pkg])).rows[0].s;
    const d = await rpc("propose_god_act", ["god_delete", JSON.stringify(["C-26", "team:not_owner"]), "packages", pkg, sub, "{}", null, null, U.stephen, randomUUID()]);
    expect(d.statement).toContain(GOD_STATEMENT_TEXT.stays);
    pages.push(await page(d.act_id));
    // AC-GOD-02's attachment delete: its records part names two kinds whose table names hold an underscore, each in its declared
    // plain words (review round 2, H-B; review round 6, L4)
    const objectSha = "5".repeat(64);
    await state.db!.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 5, 'text/plain', 'attachments/five', $2)`, [objectSha, U.stephen]);
    const binding = (await state.db!.query<{ id: string }>(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3) returning id`, [objectSha, state.project, U.stephen])).rows[0].id;
    const bsha = (await state.db!.query<{ s: string }>(`select god_subject_sha256('object_bindings', $1) as s`, [binding])).rows[0].s;
    const o = await rpc("propose_god_act", ["god_delete", JSON.stringify(["C-26"]), "object_bindings", binding, bsha, "{}", null, null, U.stephen, randomUUID()]);
    expect(statementSections(o.statement).parts[3].lines[0]).toBe("Records: attachments, stored files.");
    pages.push(await page(o.act_id));
    for (const html of pages) {
      const main = html.slice(html.indexOf("<h1>"));
      const seen = onScreen(main);
      const w = { headings: tags(seen, "h[1-6]"), buttons: tags(seen, "button"), text: seen.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
                  terms: pageTerms(seen) };
      expect(wordingProblems(w)).toEqual([]);
      expect(w.text.match(RULE_IDS) ?? []).toEqual([]);
      expect(w.text).not.toMatch(/\bdigest/i);
      // the values are still on the page, inside detail: the first line, the rule codes, the subject with its fingerprint
      expect(unescape(main)).toMatch(/<details data-statement-detail="true"><summary>Codes and fingerprints<\/summary><ul><li>GOD act: /);
      expect(unescape(main)).toContain("<li>C-26: ");
      expect(unescape(main)).toMatch(/<li>Subject: [a-z_]+ [0-9a-f-]{36}, fingerprint [0-9a-f]{64}\.<\/li>/);
    }
    // every line of the statement is shown or kept in detail, none dropped or reworded
    const { head, parts } = statementSections(d.statement);
    const all = [shownLines(null, head), ...parts.map((p) => shownLines(p.title, p.lines))];
    expect(all.flatMap((x) => x.detail).length).toBeGreaterThan(2);
    for (const p of parts) for (const l of p.lines) expect(unescape(pages[1])).toContain(l.replace(/^- /, ""));
  });

  it("reads the state back: after the act is cancelled it says so and offers no control", async () => {
    const sub = (await state.db!.query<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [U.outsider])).rows[0].s;
    const other = await rpc("propose_god_act", ["grant_god", JSON.stringify(["C-26"]), "users", U.outsider, sub, "{}", null, null, U.stephen, randomUUID()]);
    await rpc("cancel_god_act", [other.act_id, U.stephen, randomUUID()]);
    const html = await page(other.act_id);
    expect(html).toContain(`data-act-state="cancelled"`);
    expect(html).toContain(ACT_STATE_TEXT.cancelled);
    expect(html).not.toContain("data-statement-actions");
  });

  it("a reader not concerned gets not found; signed out, the sign-in gate", async () => {
    as(U.outsider);
    await expect(page(act.act_id)).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
    as(null);
    expect(await page(act.act_id)).not.toContain(act.statement_sha256);
    as(U.stephen);
  });

  it("the controls go through the shared action hook, naming the digest shown; a moved state refreshes the page", () => {
    const s = src("app/god/acts/[actId]/StatementActions.tsx");
    expect(s).toContain('import { useAction } from "@/ui/announce"');
    expect(s).toMatch(/useAction\(/);
    expect(s).toContain("body: { statementSha256: digest }");
    expect(s.match(/disabled=\{busy\}/g)).toHaveLength(2);
    expect(s).toContain("{region}");
    expect(s).not.toMatch(/\bfetch\(/);
    expect(src("app/god/acts/[actId]/page.tsx")).toContain('loadView<GodActView>("god_act_view"');
    expect([412, 409, 403, 422].map((status) => actStateMoved({ status }))).toEqual([true, true, false, false]);
    expect(approvedText({ data: { state: "applied", entry_seq: 7 } })).toBe("Approved and applied: the act ran, and the override record holds it as entry 7.");
    expect(cancelledText({ data: { state: "cancelled" } })).toBe("Cancelled: nothing changed and no entry was added.");
    expect(approvedText({ data: {} })).toMatch(/did not say/);
  });

  it("the parser reports a part the text lacks, and every state has its words", () => {
    const text = ["GOD act: x.", "", ...GOD_STATEMENT_PARTS.slice(0, 4).flatMap((t, i) => [`${i + 1}. ${t}`, "- a line"])].join("\n");
    const r = statementSections(text);
    expect(r.head).toEqual(["GOD act: x."]);
    expect(r.parts.map((p) => p.title)).toEqual(GOD_STATEMENT_PARTS.slice(0, 4));
    expect(r.missing).toEqual([GOD_STATEMENT_PARTS[4]]);
    expect(Object.keys(ACT_STATE_TEXT).sort()).toEqual([...GOD_ACT_STATES].sort());
    expect([isActState("stale"), isActState("gone")]).toEqual([true, false]);
  });
});
