// T-GOD02-06 deciding evidence, the badge part (plan §6 row GOD-02 badge part; spec SPEC v0.18 REQ-GOD-08, AC-GOD-02 badge part;
// review round 1, M2): an applied override act shows where the evidence of the rule it set aside would have appeared. The real
// delivery page, rendered on the server against PGlite: an act whose subject is a delivery version shows its badge at that version,
// one whose subject is the version's acceptance decision shows it at the acceptance, each with the rule's sentence, the holder and
// the approver; an act on another subject shows no badge there. The project's Records tab lists the project's entries
// (GodEntryList), read for that tab only (review round 1, L7).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import ProjectPage from "@/app/projects/[projectId]/page";
import { GOD_RISK_TEXT, GOD_STATEMENT_PARTS, godRuleCodes } from "@/domain/god";
import { GodBadges, GodEntryItem, groupCorrections } from "@/app/god/GodEntries";
import type { GodEntry } from "@/ops/godRecord";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the test reads its documented fields
const q = async (fn: string, args: unknown[]): Promise<any> => (await state.db!.query<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const R = "00000000-0000-4000-8000-0000000000b7";   // the evidence reviewer
const unescape = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const content = JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.6", adr_refs: [], plan: { text: "p" },
  tasks: [{ id: "T-1" }], criteria: [{ id: "AC-01", text: "t", check: "c" }] });

let pkg: string; let delivery: string; let version: string; let decision: string; let other: string;
let onVersion: number; let onDecision: number; let onOther: number; let holder: string; let approver: string;

/** Demo (a holder) proposes the probe on `kind`/`id` and approves its statement, as a person holder's act is approved by its
 *  holder (approve_god_act): the entry's seq. */
async function act(operation: string, kind: string, id: string, rules: string[]): Promise<number> {
  const sub = (await state.db!.query<{ s: string }>(`select god_subject_sha256($1, $2) as s`, [kind, id])).rows[0].s;
  const p = await q("propose_god_act", [operation, JSON.stringify(rules), kind, id, sub, "{}", null, null, U.demo, rid()]);
  const a = await q("approve_god_act", [p.act_id, p.statement_sha256, U.demo, rid()]);
  expect(a).toMatchObject({ state: "applied" });
  return Number(a.entry_seq);
}

// PGlite only (staging run 2026-12-09). The probe changes the schema of this file's database. It renames god_operations() and
// adds probe functions. On the staging branch, the change stays after the run. These tests cannot run in one transaction that
// is rolled back. A refused call stops the transaction. The harness uses no savepoint.
const REMOTE = !!process.env.STAGING_DATABASE_URL;

beforeAll(async () => {
  if (REMOTE) return;
  await boot();
  // probe operations on a delivery version and on a decision, declared in this file's database only
  await state.db!.exec(`
    alter function god_operations() rename to god_operations_declared;
    create function god_operations() returns table (name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
    language sql stable set search_path = public as $f$
      select * from god_operations_declared()
      union all values ('probe_version', 'god_probe_version', 'submissions', 'p_submission', null::text, 'none', 'Probes a version.', 'Nothing to undo.'),
                       ('probe_decision', 'god_probe_decision', 'decisions', 'p_decision', null::text, 'none', 'Probes a decision.', 'Nothing to undo.')
    $f$;
    create function god_probe_version(p_submission uuid, p_actor uuid, p_request_id uuid) returns jsonb
    language sql as $f$ select jsonb_build_object('status', 'probed', 'submission_id', p_submission) $f$;
    create function god_probe_decision(p_decision uuid, p_actor uuid, p_request_id uuid) returns jsonb
    language sql as $f$ select jsonb_build_object('status', 'probed', 'decision_id', p_decision) $f$;
    insert into users (id, email, admitted_at) values ('${R}', 'badge.reviewer@example.test', now());`);
  await q("add_member", [state.project, R, U.stephen, rid()]);
  await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
  await q("grant_god", [U.demo, U.stephen, rid()]);
  // an accepted delivery version, and a second delivery
  pkg = (await q("create_package", [state.project, "Badges", U.demo, rid()])).package_id;
  const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  const submit = (title: string, output: string) => q("submit_delivery", [pkg, null, title, r.revision_id, r.content_sha256, output, null, null,
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-01", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
  const s = await submit("Badged delivery", "commit B");
  await q("record_assessment", [s.submission_id, s.content_sha256, "AC-01", "satisfied", "checked", R, rid()]);
  await q("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, rid(), null,
    JSON.stringify({ applies: false, changed_units: ["app/src/x.ts"], coverage_version: await q("coverage_inventory_version", [state.project]) })]);
  delivery = s.delivery_id; version = s.submission_id;
  decision = (await state.db!.query<{ id: string }>(`select id from decisions where gate = 2 and subject_sha256 = $1`, [s.content_sha256])).rows[0].id;
  other = (await submit("Another delivery", "commit O")).submission_id;
  onVersion = await act("probe_version", "submissions", version, ["C-26"]);
  onDecision = await act("probe_decision", "decisions", decision, ["C-12"]);
  onOther = await act("probe_version", "submissions", other, ["C-26"]);
  const name = async (id: string) => (await state.db!.query<{ n: string }>(`select god_actor_name($1) as n`, [id])).rows[0].n;
  holder = await name(U.demo); approver = await name((await state.db!.query<{ a: string }>(`select approver_id as a from god_record where seq = $1`, [onVersion])).rows[0].a);
}, 120_000);

/** The badge whose entry is `seq`: its summary line, or null when the page has none. */
const badge = (html: string, seq: number) => {
  const m = new RegExp(`<details[^>]*data-god-badge="${seq}"[^>]*>\\s*<summary[^>]*>([\\s\\S]*?)</summary>`).exec(html);
  return m ? unescape(m[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim() : null;
};

describe.skipIf(REMOTE)("the badge where the set-aside rule's evidence appears (AC-GOD-02 badge part)", () => {
  it("an act on the version shows at the version, an act on its acceptance at the acceptance, each with the rule's sentence, the holder and the approver; an act on another version shows no badge here", async () => {
    for (const viewer of [U.stephen, U.demo, R]) {
      as(viewer);
      const html = renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, deliveryId: delivery }) }));
      const atVersion = badge(html, onVersion); const atDecision = badge(html, onDecision);
      expect(atVersion, viewer).toBe(`version 1 — ${godRuleCodes()["C-26"].sentence} set aside by an override act of ${holder}, approved by ${approver} (${atVersion!.match(/\(([^)]*)\)$/)![1]})`);
      expect(atDecision, viewer).toMatch(new RegExp(`^accepted — ${godRuleCodes()["C-12"].sentence.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} set aside by an override act of ${holder}, approved by ${approver} \\(`));
      // each at its place: the version's badge before the acceptance line, the acceptance's inside it
      const accepted = html.indexOf("<strong>Accepted at delivery acceptance (Gate 2)</strong>");
      expect(html.indexOf(`data-god-badge="${onVersion}"`)).toBeLessThan(accepted);
      expect(html.indexOf(`data-god-badge="${onDecision}"`)).toBeGreaterThan(accepted);
      expect(html).not.toContain(`data-god-badge="${onOther}"`);
    }
  });
});

describe.skipIf(REMOTE)("the project's Records tab (AC-GOD-03 readers part)", () => {
  const project = async (tab?: string) => renderToStaticMarkup(await ProjectPage({ params: Promise.resolve({ projectId: state.project }), searchParams: Promise.resolve({ tab }) }));
  it("lists the entries whose subject is in the project, newest first, with the rules, the holder and the approver", async () => {
    as(U.demo);
    const html = await project("records");
    expect(html).toMatch(/<ul data-god-entries="[^"]*">/);
    const seqs = [...html.matchAll(/data-god-entry="(\d+)"/g)].map((m) => Number(m[1]));
    expect(seqs).toEqual([onOther, onDecision, onVersion]);
    const text = unescape(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
    expect(text).toContain("Override record entries");
    expect(text).toContain(`Holder: ${holder}`);
    expect(text).toContain(`Approver: ${approver}`);
    expect(text).toContain(godRuleCodes()["C-12"].sentence);
  });
  it("is read for the Records tab only: the Work tab's markup carries no entry", async () => {
    as(U.demo);
    const html = await project();
    expect(html).not.toContain("data-god-entry=");
    expect(html).not.toContain("Override record entries");
  });
});

// state audit of T-GOD02-08, L-2: the screens group and find the badge's acts by the server's chain (root_seq and the subject each
// entry names after the corrections before it), the kind as well as the id, never by a chain walked on the client
describe("the badge and the grouping read the server's chain (T-GOD02-08, audit L-2)", () => {
  const X = randomUUID();
  const entry = (seq: number, kind: string, o: Partial<GodEntry> = {}): GodEntry => ({ seq, id: randomUUID(), entry_kind: kind, act_id: null, operation: null,
    rule_codes: ["C-26"], approver_id: null, approver: "S", holder_id: null, holder: "H", holder_kind: "person", granter_id: null, granter: null,
    occurred_at: "2026-12-07T00:00:00Z", subject_kind: null, subject_id: null, subject_sha256: null, statement: null, statement_sha256: null,
    before_sha256: null, content_gone: false, cites_seq: null, carried: null, project_id: null, prev_sha256: "0", entry_sha256: "0",
    root_seq: seq, chain_subject_kind: null, chain_subject_id: null, ...o });
  // an act on the version X; a correction of it that names the decision X; an act on the decision X; a correction whose root is not listed
  const onX = entry(1, "act", { subject_kind: "submissions", subject_id: X, chain_subject_kind: "submissions", chain_subject_id: X });
  const fix = entry(2, "correction", { cites_seq: 1, root_seq: 1, subject_kind: "decisions", chain_subject_kind: "decisions", chain_subject_id: X });
  const onDecisionX = entry(3, "act", { subject_kind: "decisions", subject_id: X, chain_subject_kind: "decisions", chain_subject_id: X });
  const stray = entry(4, "correction", { cites_seq: 99, root_seq: 99 });
  const entries = [onX, fix, onDecisionX, stray];
  const shown = (kind: string) => {
    const el = GodBadges({ entries, subjectKind: kind, subjectId: X, decision: "d" });
    return el === null ? [] : [...renderToStaticMarkup(el).matchAll(/data-god-badge="(\d+)"/g)].map((m) => Number(m[1]));
  };
  it("groups each correction under the root the server sends", () => {
    expect(groupCorrections(entries).map((g) => [g.entry.seq, g.corrections.map((c) => c.seq)])).toEqual([[1, [2]], [3, []]]);
  });
  it("shows an act where it or a correction of it names the record by kind and id; an act on another kind with the same id stays out", () => {
    expect(shown("submissions")).toEqual([1]);
    expect(shown("decisions")).toEqual([1, 3]);
    expect(shown("evidence_items")).toEqual([]);
  });
  it("an entry shows each warning of its kept statement in strong text, as the approver read it (T-GOD03-06, REQ-GOD-04)", () => {
    const text = GOD_STATEMENT_PARTS.flatMap((t, i) => [`${i + 1}. ${t}`, "A line.", ...(i === 1 ? [GOD_RISK_TEXT.lockOut, GOD_RISK_TEXT.auditLoss, GOD_RISK_TEXT.auditChange] : [])]).join("\n");
    const html = unescape(renderToStaticMarkup(GodEntryItem({ e: entry(5, "act", { statement: text }) }) as ReactElement));
    expect([...html.matchAll(/<strong data-statement-risk="true">(.*?)<\/strong>/g)].map((m) => m[1])).toEqual([GOD_RISK_TEXT.lockOut, GOD_RISK_TEXT.auditLoss, GOD_RISK_TEXT.auditChange]);
    expect(html).toContain("<li>A line.</li>");
  });
});
