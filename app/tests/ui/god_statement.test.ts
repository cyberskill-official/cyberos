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
import { groupQueue, type QueueView } from "@/ui/steps";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
// a god_act_view row the test sets stands for the server's answer, for a statement the database would not write (review round 12, L5)
const mocked = vi.hoisted(() => ({ view: null as Record<string, unknown> | null }));
vi.mock("@/ui/load", async (orig) => {
  const m = await orig<typeof import("@/ui/load")>();
  return { ...m, loadView: async <T,>(fn: string, args: Record<string, unknown>) =>
    fn === "god_act_view" && mocked.view !== null ? { actorId: String(args.p_act), data: mocked.view as T } : m.loadView<T>(fn, args) };
});
import GodActPage from "@/app/god/acts/[actId]/page";
import { actStateMoved, approvedText, cancelledText } from "@/app/god/acts/[actId]/StatementActions";
import { ACT_STATE_TEXT, isActState, nameSegments, shownLines, statementSections, unboundedNames } from "@/app/god/statement";
import { GOD_ACT_STATES, GOD_RISK_TEXT, GOD_STATEMENT_PARTS, GOD_STATEMENT_TEXT } from "@/domain/god";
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
  // an act on the holder's own record: no act changes a person's record any more (grant_god in T-GOD02-04a, admit_user and
  // hand_over_org_admin in its review round 1, H3 and the owner-record guard), so the users subject is the holder's own notice setting
  const sub = (await state.db!.query<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [U.stephen])).rows[0].s;
  act = await rpc("propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", U.stephen, sub, JSON.stringify({ p_on: true }), null, null, U.stephen, randomUUID()]);
}, 120_000);

describe("the statement screen (PGlite)", () => {
  it("review 1a M-1: an act that is out of date shows no approval text, only the line to cancel it; My work says to decide on it, true in both states", async () => {
    const [{ name: before }] = (await state.db!.query<{ name: string }>(`select name from projects where id = $1`, [state.project])).rows;
    const sub = (await state.db!.query<{ s: string }>(`select god_subject_sha256('projects', $1) as s`, [state.project])).rows[0].s;
    const d = await rpc("propose_god_act", ["god_delete", JSON.stringify(["C-26", "channel:approval_needs_session"]), "projects", state.project, sub, "{}", null, null, U.stephen, randomUUID()]);
    // the sentence that My work shows (groupQueue), not the view's label (review 2 M-1 of batch D2; AC-66: the act is the primary action)
    const item = async () => groupQueue(await rpc("resume_view", [U.stephen]) as unknown as QueueView, () => "")["your turn"]
      .find((w) => w.href === `/god/acts/${d.act_id}`);
    try {
      const fresh = await page(d.act_id);
      expect(fresh).toContain('data-act-approval-state="waits"');
      expect(fresh).not.toContain("data-act-stale");
      expect(await item()).toMatchObject({ act: "Decide on the override act", sentence: expect.stringMatching(/^Decide on the override act: /) });
      await state.db!.query(`update projects set name = $1 where id = $2`, [`${before} renamed`, state.project]);
      const stale = unescape(await page(d.act_id));
      expect(stale).not.toContain("data-act-approval-state");
      expect(stale).not.toContain("It waits for your approval");
      expect(stale).toContain("data-act-stale");
      expect(stale).toContain("Cancel the act and propose it again.");
      expect(await item()).toMatchObject({ act: "Decide on the override act", sentence: expect.stringMatching(/^Decide on the override act: /) });
    } finally {
      await state.db!.query(`update projects set name = $1 where id = $2`, [before, state.project]);
      await rpc("cancel_god_act", [d.act_id, U.stephen, randomUUID()]);
    }
  });
  // each name bounded by the quoting the database wrote, never by its glyphs (review round 11, B-L1 and B-L2)
  it("a right-to-left project name and member name render in their stored order, each inside <bdi> in its own bounded span; a quote lookalike stays inside its span", async () => {
    const hebrewProject = "\u05e4\u05e8\u05d5\u05d9\u05e7\u05d8", hebrewMember = "\u05d3\u05e0\u05d4";
    const lookalike = "Ann\u02ee, Bob\u02ee";   // U+02EE looks like a double quote and is not on god_quote's list
    const [{ name: before }] = (await state.db!.query<{ name: string }>(`select name from projects where id = $1`, [state.project])).rows;
    const [{ dn: demoName }] = (await state.db!.query<{ dn: string }>(`select display_name as dn from users where id = $1`, [U.demo])).rows;
    const [{ dn: stephenName }] = (await state.db!.query<{ dn: string }>(`select display_name as dn from users where id = $1`, [U.stephen])).rows;
    await state.db!.query(`update projects set name = $1 where id = $2`, [hebrewProject, state.project]);
    await state.db!.query(`update users set display_name = $1 where id = $2`, [hebrewMember, U.demo]);
    await state.db!.query(`update users set display_name = $1 where id = $2`, [lookalike, U.stephen]);
    let d: { act_id: string; statement: string };
    try {
      const sub = (await state.db!.query<{ s: string }>(`select god_subject_sha256('projects', $1) as s`, [state.project])).rows[0].s;
      d = await rpc("propose_god_act", ["god_delete", JSON.stringify(["C-26", "channel:approval_needs_session"]), "projects", state.project, sub, "{}", null, null, U.stephen, randomUUID()]);
    } finally {
      await state.db!.query(`update projects set name = $1 where id = $2`, [before, state.project]);
      await state.db!.query(`update users set display_name = $1 where id = $2`, [demoName, U.demo]);
      await state.db!.query(`update users set display_name = $1 where id = $2`, [stephenName, U.stephen]);
    }
    const people = statementSections(d.statement).parts[3].lines.find((l) => l.startsWith("People: "))!;
    const names = nameSegments(people)!.filter((s) => s.name).map((s) => s.text);
    expect(names[0]).toBe(hebrewProject);
    expect(names).toEqual(expect.arrayContaining([hebrewMember, lookalike]));
    const html = unescape(await page(d.act_id));
    const span = (n: string) => `<span data-statement-name="true">"<bdi>${n}</bdi>"</span>`;
    // the People line inside part 4 (the holder's name is also on the first line, in detail)
    const part4 = html.slice(html.indexOf(`data-statement-part="${GOD_STATEMENT_PARTS[3]}"`));
    expect(html).toContain(`proposed by ${span(lookalike)}.`);
    const at = [span(hebrewProject), span(hebrewMember), span(lookalike)].map((s) => part4.indexOf(s));
    expect(at.every((i) => i > 0)).toBe(true);
    // the project's name, then the line's own ": " outside any name, then the members: in the statement's order
    expect(part4).toContain(`the current members of the project ${span(hebrewProject)}: `);
    expect(at[0]).toBeLessThan(Math.min(at[1], at[2]));
    // the members in the stored line's order, relative to each other too (review round 13, L-c)
    expect(at[1] < at[2]).toBe(names.indexOf(hebrewMember) < names.indexOf(lookalike));
    // the lookalike name whole inside one span: its comma and its quote-like characters never split it
    expect(part4.match(/<span data-statement-name="true">/g)!.length).toBe(names.length);
    expect(html).not.toContain("This statement lacks");
  });
  // each name shown exactly as god_quote wrote it, its inner quotes still doubled, inside one span (review round 12, M1, L4)
  it("a name holding quotes shows as stored, each \"\" inside its one span, and every stored line is on the page", async () => {
    const names = { member: 'Alice", "Bob', project: 'Team": "Mallory', holder: 'Ann", "Root', person: 'X" (an agent), "Y' };
    const [{ name: before }] = (await state.db!.query<{ name: string }>(`select name from projects where id = $1`, [state.project])).rows;
    const dn = async (u: string) => (await state.db!.query<{ dn: string }>(`select display_name as dn from users where id = $1`, [u])).rows[0].dn;
    const was = { demo: await dn(U.demo), stephen: await dn(U.stephen), outsider: await dn(U.outsider) };
    const setName = (u: string, n: string) => state.db!.query(`update users set display_name = $1 where id = $2`, [n, u]);
    const span = (n: string) => `<span data-statement-name="true">"<bdi>${n.replaceAll('"', '""')}</bdi>"</span>`;
    const stored = (statement: string) => { const { head, parts } = statementSections(statement); return [...head, ...parts.flatMap((p) => p.lines)].map((l) => l.replace(/^- /, "")); };
    let other: string | null = null;
    try {
      await state.db!.query(`update projects set name = $1 where id = $2`, [names.project, state.project]);
      await setName(U.demo, names.member); await setName(U.stephen, names.holder); await setName(U.outsider, names.person);
      const psub = (await state.db!.query<{ s: string }>(`select god_subject_sha256('projects', $1) as s`, [state.project])).rows[0].s;
      const d = await rpc("propose_god_act", ["god_delete", JSON.stringify(["C-26", "channel:approval_needs_session"]), "projects", state.project, psub, "{}", null, null, U.stephen, randomUUID()]);
      // the person the subject is: the holder's own record (the only users subject an act names since T-GOD02-04a review round 1)
      const usub = (await state.db!.query<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [U.stephen])).rows[0].s;
      const g = await rpc("propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", U.stephen, usub, JSON.stringify({ p_on: true }), null, null, U.stephen, randomUUID()]);
      other = g.act_id;
      // the holder's name too, read live by the view for the Who acts panel, so the page is read before the names go back
      for (const [act, inside] of [[d, [names.project, names.member, names.holder]], [g, [names.holder]]] as const) {
        expect(statementSections(act.statement).missing).toEqual([]);
        const html = unescape(await page(act.act_id));
        for (const n of inside) expect(html).toContain(span(n));
        expect(html).toContain(`Holder: ${span(names.holder)}</li>`);
        // the approver of a person's own act is the holder: the second name of "Who acts", in its own span (review round 13, L-b)
        expect(html).toContain(`Approver: ${span(names.holder)}</li>`);
        const text = html.replace(/<[^>]+>/g, "");
        for (const l of stored(act.statement)) expect(text).toContain(l);
        expect(html).not.toContain("This statement lacks");
      }
    } finally {
      await state.db!.query(`update projects set name = $1 where id = $2`, [before, state.project]);
      await setName(U.demo, was.demo); await setName(U.stephen, was.stephen); await setName(U.outsider, was.outsider);
      if (other !== null) await rpc("cancel_god_act", [other, U.stephen, randomUUID()]);
    }
  });
  // a statement the database would not write, read through a mocked god_act_view row: no approval offered (review round 12, L5)
  it("a statement whose first line or approver line does not parse says not to approve it and offers no Approve control", async () => {
    const view = await rpc("god_act_view", [act.act_id, U.stephen]);
    expect(view.can_approve).toBe(true);
    const broken = {
      first: act.statement.replace(/proposed by "/, "proposed by "),
      approver: act.statement.replace(/^Approver: .*$/m, `Approver: The person directing this agent's session approves it, in their own signed-in session. That person: "Eve.`),
    };
    try {
      for (const statement of Object.values(broken)) {
        expect(statement).not.toBe(act.statement);
        mocked.view = { ...view, statement };
        const html = unescape(await page(act.act_id));
        expect(html).toContain("Do not approve it");
        expect(html).not.toContain(">Approve this statement and run the act</button>");
        expect(html).toContain(">Cancel the act</button>");
      }
    } finally { mocked.view = null; }
  });
  it("a name line whose quoting does not parse is reported missing, so the screen says not to approve it", () => {
    const broken = act.statement.replace(/^People: .*$/m, 'People: the current members of the project "Team: "Ann".');
    expect(statementSections(broken).missing).toEqual([unboundedNames("Who and what it affects", "People: ")]);
    expect(nameSegments('People: "Team"": x".')).toEqual([{ text: "People: ", name: false }, { text: 'Team": x', name: true }, { text: ".", name: false }]);
    expect(nameSegments('People: "Team.')).toBeNull();
    expect(nameSegments('People: a"b.')).toBeNull();
    const firstBroken = act.statement.replace(/proposed by "/, "proposed by ");
    expect(statementSections(firstBroken).missing).toContain(unboundedNames(null, "GOD act: "));
  });
  it("shows the five parts in their declared order, the statement's own lines, its digest and the state the server holds", async () => {
    const html = unescape(await page(act.act_id));
    expect(html).toContain("<h1>Statement of the risks</h1>");
    const at = GOD_STATEMENT_PARTS.map((t) => html.indexOf(`data-statement-part="${t}"`));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    // the five parts are the screen's only sections (h2): who acts is part of the statement's head (structure rule, N2 e2e run)
    expect([...html.matchAll(/<h2>([^<]*)<\/h2>/g)].map((m) => m[1])).toEqual([...GOD_STATEMENT_PARTS]);
    expect(html).toContain('<p id="who-acts"><strong>Who acts</strong></p><ul aria-labelledby="who-acts">');
    expect(html).not.toMatch(/<section[^>]*who-acts/);   // plain lines of the head, no box (review L-5)
    for (const p of statementSections(act.statement).parts) for (const l of p.lines) expect(html.replace(/<[^>]+>/g, "")).toContain(l.replace(/^- /, ""));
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
    for (const p of parts) for (const l of p.lines) expect(unescape(pages[1]).replace(/<[^>]+>/g, "")).toContain(l.replace(/^- /, ""));
  });

  it("reads the state back: after the act is cancelled it says so and offers no control", async () => {
    const sub = (await state.db!.query<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [U.stephen])).rows[0].s;
    const other = await rpc("propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", U.stephen, sub, JSON.stringify({ p_on: false }), null, null, U.stephen, randomUUID()]);
    await rpc("cancel_god_act", [other.act_id, U.stephen, randomUUID()]);
    const html = await page(other.act_id);
    expect(html).toContain(`data-act-state="cancelled"`);
    expect(html).toContain(ACT_STATE_TEXT.cancelled);
    expect(html).not.toContain("data-statement-actions");
  });

  // T-GOD03-06 (REQ-GOD-04; AC-GOD-06, the statement part)
  it("the warnings of an act show in strong text in the part on what will change, before the control that approves; an act with no risk shows none", async () => {
    const row = (await state.db!.query<{ id: string }>(`select request_id as id from request_log order by created_at limit 1`)).rows[0].id;
    const sub = (await state.db!.query<{ s: string }>(`select god_subject_sha256('request_log', $1) as s`, [row])).rows[0].s;
    const d = await rpc("propose_god_act", ["god_delete", JSON.stringify(["god:not_owner", "core:record_immutable"]), "request_log", row, sub, "{}", null, null, U.stephen, randomUUID()]);
    const html = unescape(await page(d.act_id));
    const at = [GOD_RISK_TEXT.lockOut, GOD_RISK_TEXT.auditLoss].map((t) => html.indexOf(`<strong data-statement-risk="true">${t}</strong>`));
    expect(at[0]).toBeGreaterThan(html.indexOf(`data-statement-part="${GOD_STATEMENT_PARTS[1]}"`));
    expect(at[1]).toBeGreaterThan(at[0]);
    expect(html.indexOf(`data-statement-part="${GOD_STATEMENT_PARTS[2]}"`)).toBeGreaterThan(at[1]);
    expect(html.indexOf("data-statement-actions")).toBeGreaterThan(at[1]);
    expect(onScreen(html)).toContain(GOD_RISK_TEXT.auditLoss);   // not inside closed detail
    await rpc("cancel_god_act", [d.act_id, U.stephen, randomUUID()]);
    expect(await page(act.act_id)).not.toContain("data-statement-risk");
  });

  // T-GOD03-06 (REQ-GOD-03): the person who approves a grant to an agent reads the words that the right stands on
  it("a grant to an agent shows the granter's words, bounded and outside closed detail, before the two risks", async () => {
    const agent = (await rpc("register_service_identity", ["Words agent", U.stephen, true, new Date(Date.now() + 864e5).toISOString(), "a".repeat(64), U.stephen, randomUUID()])).identity_id as string;
    const args = JSON.stringify({ p_standing_statement: 'It may set aside "any" rule.\nAt night too.' });
    const sub = (await state.db!.query<{ s: string }>(`select god_act_subject_sha256('grant_god', 'users', $1, god_operation_input('grant_god', $2::jsonb, $1)) as s`, [agent, args])).rows[0].s;
    const d = await rpc("propose_god_act", ["grant_god", JSON.stringify(["god:session_only"]), "users", agent, sub, args, null, null, U.stephen, randomUUID()]);
    const html = unescape(await page(d.act_id)); const seen = onScreen(html);
    expect(seen).toContain('<span data-statement-name="true">"<bdi>It may set aside ""any"" rule. At night too.</bdi>"</span>');
    expect(seen.indexOf("It may set aside")).toBeGreaterThan(seen.indexOf(`data-statement-part="${GOD_STATEMENT_PARTS[1]}"`));
    expect(seen.indexOf(GOD_RISK_TEXT.standingAdded)).toBeGreaterThan(seen.indexOf("It may set aside"));
    expect(seen.indexOf("data-statement-actions")).toBeGreaterThan(seen.indexOf(GOD_RISK_TEXT.standingAdded));
    // a line of words whose quoting does not parse offers no approval
    const text = (await state.db!.query<{ s: string }>(`select statement as s from god_acts where id = $1`, [d.act_id])).rows[0].s;
    expect(statementSections(text).missing).toEqual([]);
    expect(statementSections(text.replace("At night too.", 'At "night too.')).missing).toEqual(["words the screen can bound on the standing statement's line"]);
    await rpc("cancel_god_act", [d.act_id, U.stephen, randomUUID()]);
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
    // a refused direction token refreshes too: the answer's reason is the bare code, as errors.ts sets it (state audit L-1 round)
    expect(actStateMoved({ status: 403, data: { reason: "god:direction_missing", token_state: "revoked" } })).toBe(true);
    expect(actStateMoved({ status: 403, data: { reason: "god:not_god_holder" } })).toBe(false);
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
