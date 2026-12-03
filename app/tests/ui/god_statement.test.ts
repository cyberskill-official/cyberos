// T-GOD02-03 deciding evidence, the screen part (plan §6 row GOD-02; spec SPEC v0.18 REQ-GOD-04, REQ-GOD-11, §13 "Statement of the
// risks"; DEC-248 clauses 4 and 5): the statement screen shows the text the database built, split at the five declared headings in
// their order, with its digest and the act's state as the server holds it, never computed on the page; its approver sees Approve and
// Cancel, which go through the shared action hook (busy until settled, one request id per intent, failure announced) and name the
// digest shown; a reader not concerned gets not found; a state that moved (stale, already decided) refreshes the page. Real page and
// view on PGlite.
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
import { ACT_STATE_TEXT, isActState, statementSections } from "@/app/god/statement";
import { GOD_ACT_STATES, GOD_STATEMENT_PARTS } from "@/domain/god";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const page = async (actId: string) => renderToStaticMarkup(await GodActPage({ params: Promise.resolve({ actId }) }));
const src = (p: string) => readFileSync(join(__dirname, "..", "..", "src", p), "utf8");
const unescape = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await state.db!.query<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;

let act: { act_id: string; statement: string; statement_sha256: string };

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
    expect(html).toContain(`<code data-statement-digest="true">${act.statement_sha256}</code>`);
    expect(html).toContain(`data-act-state="proposed"`);
    expect(html).toContain(ACT_STATE_TEXT.proposed);
    expect(html).toContain(">Approve this statement and run the act</button>");
    expect(html).toContain(">Cancel the act</button>");
    expect(html).not.toContain("This statement lacks");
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
