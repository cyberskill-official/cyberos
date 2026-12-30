// T-GOD02-03 deciding evidence, the database part (plan §6 row GOD-02, the statement and states part of AC-GOD-02; spec SPEC v0.18
// §26 REQ-GOD-04, REQ-GOD-05, REQ-GOD-11; ADR-016 point 3; migration 0148). A holder starts the three acts AC-GOD-02 names, each a
// rule forbids: accepting a delivery with a required criterion unsatisfied, deleting a decision, and deleting a project's
// attachment. Before anything runs, the statement names the rules, the change, whether and how it can be undone, who and what it
// affects, and what the record keeps, each part from the declaration's texts (god.ts, equal to the database's); a delete's statement
// lists its dependents with their digests and what stays. A cancelled act and a stale one change nothing and add no entry; an
// approval naming another digest, or by anyone but the approver, runs nothing; an applied act is one entry with every field of
// D-066 the act has; a refusal the operation raises rolls the approval back, the act still proposed. Only the act functions change
// an act's state, along the declared transitions (review round 2, N6); a direct write is refused.
//
// Setting the rules aside is T-GOD02-04a to -04c (god_set_aside in every guard), and the delete's runner is T-GOD02-05 (god_delete):
// approving the first act is refused by the acceptance's own rule, and approving a delete the act names no record rule for is
// refused by that record's rule, each changing nothing (checked below); the badge and an applied act of AC-GOD-02 come with them. The agents' acts (AC-GOD-04) are
// tests/god_agent_acts.test.ts.
//
// Also here (AC-GOD-01's act part; revision v0.29, T-GOD03-02): a holder who is not S grants and revokes GOD by a GOD act that names
// god:not_owner and god:session_only, refused `[god:not_owner]` by the operation without the first, nothing stored, and applied
// with both, each with its entries; an act naming a code no act sets aside is refused with that code.
import { describe, it, expect, beforeAll } from "vitest";
import { withSessionCode } from "./_session_code";
import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { authStandIn, asRole, open, openLocalAt, seed, U, withRollback, withSessions, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";
import {
  GOD_ACT_STATES, GOD_ACT_TRANSITIONS, GOD_CODES, GOD_OPERATIONS, GOD_NOT_OWNER_CAUSES, GOD_STATEMENT_LINE_PREFIXES,
  GOD_ACT_APPROVAL_STATES, GOD_ACT_USE_STATES, GOD_INSTALLATION_KIND, GOD_NEVER_SET_ASIDE, GOD_RECORD_KIND_NAMES, GOD_STATUS_NEVER_CODES, GOD_STATEMENT_PARTS, GOD_STATEMENT_SUBJECT_TEXT, GOD_STATEMENT_TEXT, GOD_KINDS_NEVER_NAMED, godRuleCodes, type GodActState,
} from "@/domain/god";
import { statementSections } from "@/app/god/statement";
import { wordingProblems } from "../e2e/support/wording";

let db: Db;
let f: ReturnType<typeof teamFixtures>;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const digest = async (kind: string, id: string) => (await q<{ s: string }>(`select god_subject_sha256($1, $2) as s`, [kind, id]))[0].s;
const head = async () => Number((await q<{ s: string }>(`select coalesce(max(seq), 0) as s from god_record`))[0].s);
const actRow = async (id: string) => (await q<{ state: GodActState; applying_txid: string | null; approved_by: string | null; decided_at: string | null }>(
  `select state, applying_txid, approved_by, decided_at from god_acts where id = $1`, [id]))[0];
type Propose = { op: keyof typeof GOD_OPERATIONS | string; codes: string[]; kind: string; id: string; sha?: string; args?: Record<string, unknown>; actor: string; token?: string | null; session?: string | null };
/** The code an act of an approval function names, so its operation gets the channel session (ADR-017 point 4; revision v0.27.1). */
const SESSION = "channel:approval_needs_session";
const propose = async (p: Propose) => rpc("propose_god_act", [p.op, JSON.stringify(await withSessionCode(q, p.op, p.codes, p.kind, p.id, p.args ?? {}, p.actor)), p.kind, p.id, p.sha ?? await digest(p.kind, p.id),
  JSON.stringify(p.args ?? {}), p.token ?? null, p.session ?? null, p.actor, rid()]);
const approve = (act: string, statementSha: string, actor: string) => rpc("approve_god_act", [act, statementSha, actor, rid()]);
const cancel = (act: string, actor: string) => rpc("cancel_god_act", [act, actor, rid()]);
/** The lines of one part of a statement, by its declared heading. */
const part = (statement: string, i: number) => {
  const lines = statement.split("\n"); const at = lines.indexOf(`${i + 1}. ${GOD_STATEMENT_PARTS[i]}`);
  const end = i + 1 < GOD_STATEMENT_PARTS.length ? lines.indexOf(`${i + 2}. ${GOD_STATEMENT_PARTS[i + 1]}`) : lines.length;
  return lines.slice(at + 1, end).filter((l) => l.trim());
};

let holder: string;          // a person holding GOD who is not S
let approver: string;        // the project's approver
let member: string;          // a member who contributes and submits
let project: string;
let sub: { id: string; sha: string };
let decision: string;
let binding: string;
let objectSha: string;

beforeAll(async () => {
  db = await open(); await seed(db); await authStandIn(db);
  f = teamFixtures(() => db);
  holder = await f.person("Holder Person"); approver = await f.person("Approver Person"); member = await f.person("Member Person");
  await rpc("grant_god", [holder, U.stephen, rid()]);
  ({ project } = await f.project(approver, [member]).then(async (p) => {
    const rev = await f.revision(p.pkg, member);
    decision = (await f.approve(rev, approver)).decision_id;
    sub = await f.submit(p.pkg, rev, member);          // AC-1 not assessed: the required criterion is unsatisfied
    return p;
  }));
  objectSha = "7".repeat(64);
  await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 7, 'text/plain', 'attachments/seven', $2)`, [objectSha, member]);
  binding = (await q<{ id: string }>(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3) returning id`, [objectSha, project, member]))[0].id;
}, 120_000);

describe("the declaration equals the database (DEC-248 clause 1; REQ-GOD-11)", () => {
  it("the act's states are god.ts's five, checked by the table", async () => {
    const def = (await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'god_acts_state_check'`))[0].d;
    expect([...def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort()).toEqual([...GOD_ACT_STATES].sort());
  });
  it("an applied act's use states are god.ts's GOD_ACT_USE_STATES, in the order god_act_use_state() decides them (state audit of T-GOD02-08, M-1)", async () => {
    const def = (await q<{ d: string }>(`select pg_get_functiondef('god_act_use_state(god_acts)'::regprocedure) as d`))[0].d;
    expect([...def.matchAll(/(?:then|else) '([a-z_]+)'/g)].map((m) => m[1])).toEqual([...GOD_ACT_USE_STATES]);
  });
  it("an act's approval states are god.ts's GOD_ACT_APPROVAL_STATES, in the order god_act_approval_state() decides them (review round 1, M-1)", async () => {
    const def = (await q<{ d: string }>(`select pg_get_functiondef('god_act_approval_state(god_acts,uuid)'::regprocedure) as d`))[0].d;
    expect([...def.matchAll(/(?:then|else) '([a-z_]+)'/g)].map((m) => m[1])).toEqual([...GOD_ACT_APPROVAL_STATES]);
    // god_act_awaits, the approval and the views read the same function
    const awaits = (await q<{ d: string }>(`select pg_get_functiondef('god_act_awaits(god_acts,uuid)'::regprocedure) as d`))[0].d;
    expect(awaits).toContain("god_act_approval_state(a, p_actor) = 'waits'");
    const approveDef = (await q<{ d: string }>(`select pg_get_functiondef('approve_god_act(uuid,text,uuid,uuid,uuid,text)'::regprocedure) as d`))[0].d;
    // the condition is in god_act_stale_reason, which approve_god_act and god_act_view call (0217, sm2-god-batch DB2-1)
    const staleDef = (await q<{ d: string }>(`select pg_get_functiondef('god_act_stale_reason(god_acts,uuid)'::regprocedure) as d`))[0].d;
    expect(staleDef).toContain("if god_act_approval_state(a, p_actor) <> 'waits' or v_sha is null");
    expect(approveDef).toContain("if god_act_stale_reason(a, p_actor) is not null then");
  });
  it("the rule codes an act names, with their sentence and undo note, are god.ts's godRuleCodes()", async () => {
    const rows = await q<{ code: string; sentence: string; undo: string }>(`select code, sentence, undo from god_rule_texts() order by code`);
    expect(Object.fromEntries(rows.map((r) => [r.code, { sentence: r.sentence, undo: r.undo }]))).toEqual({ ...godRuleCodes() });
  });
  it("the operations an act runs, with their function, subject, change, effect and undo note, are god.ts's GOD_OPERATIONS", async () => {
    const rows = await q<{ name: string; fn: string; subject_kind: string | null; id_arg: string; kind_arg: string | null; change: string; effect: string; undo: string }>(
      `select * from god_operations() order by name`);
    // reads and fixed arguments are god_operation_extras()' (T-GOD02-04a)
    const declared = Object.fromEntries(Object.entries(GOD_OPERATIONS).map(([n, o]) => {
      const { reads: _r, fixed: _f, ...rest } = o as typeof o & { reads?: unknown; fixed?: unknown }; void _r; void _f; return [n, rest];
    }));
    expect(Object.fromEntries(rows.map((r) => [r.name, { fn: r.fn, subjectKind: r.subject_kind, idArg: r.id_arg, ...(r.kind_arg ? { kindArg: r.kind_arg } : {}),
      change: r.change, effect: r.effect, undo: r.undo }]))).toEqual(declared);
    const extras = await q<{ name: string; reads: Record<string, string>; fixed: Record<string, string> }>(`select * from god_operation_extras() order by name`);
    expect(Object.fromEntries(extras.map((x) => [x.name, { reads: x.reads, fixed: x.fixed }]))).toEqual(Object.fromEntries(Object.entries(GOD_OPERATIONS)
      .filter(([, o]) => "reads" in o || "fixed" in o)
      .map(([n, o]) => [n, { reads: (o as { reads?: object }).reads ?? {}, fixed: (o as { fixed?: object }).fixed ?? {} }])));
  });
  it("the statement's fixed sentences and headings are god.ts's, each in the function that builds it", async () => {
    const def = (await q<{ d: string }>(`select pg_get_functiondef('god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)'::regprocedure) as d`))[0].d.replace(/''/g, "'");
    GOD_STATEMENT_PARTS.forEach((h, i) => expect(def, h).toContain(`'${i + 1}. ${h}'`));
    for (const [k, t] of Object.entries(GOD_STATEMENT_TEXT)) expect(def, k).toContain(t);
    for (const [k, t] of Object.entries(GOD_STATEMENT_LINE_PREFIXES)) expect(def, k).toContain(`'${t}'`);
    for (const [k, t] of Object.entries(GOD_STATEMENT_SUBJECT_TEXT)) expect(def, k).toContain(`'${t}`);   // T-GOD02-04a
  });
  it("the record kinds' plain names are god.ts's GOD_RECORD_KIND_NAMES, one for every kind the foreign keys reach, each plain (review round 6, L4)", async () => {
    expect((await q<{ n: Record<string, string> }>(`select god_kind_names() as n`))[0].n).toEqual(GOD_RECORD_KIND_NAMES);
    // every kind the statement may name: any subject kind (god_kind_named), any kind whose single-column foreign key names a column
    // of one (god_dependents' walk, any key type since T-GOD03-04), the stored files, and any kind whose foreign key names the files
    const reach = await q<{ k: string }>(`
      select c.relname::text as k from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and god_kind_named(c.relname::text)
      union
      select cl.relname::text from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
        join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
        join pg_class rc on rc.oid = c.confrelid join pg_namespace rn on rn.oid = rc.relnamespace
       where c.contype = 'f' and cardinality(c.conkey) = 1 and n.nspname = 'public' and rn.nspname = 'public'
         and god_kind_named(rc.relname::text) and not (cl.relname::text = any($1::text[]))   -- god.ts GOD_KINDS_NEVER_NAMED (audit L-4)
      union select 'objects'
      union
      select cl.relname::text from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_class rc on rc.oid = c.confrelid
        join pg_namespace rn on rn.oid = rc.relnamespace
       where c.contype = 'f' and rn.nspname = 'public' and rc.relname = 'objects'`, [[...GOD_KINDS_NEVER_NAMED]]);
    // and the installation, the one kind that names no table (revision v0.26.5, DEC-385 S2; T-GOD02-04a)
    expect(Object.keys(GOD_RECORD_KIND_NAMES).sort()).toEqual([...reach.map((r) => r.k), GOD_INSTALLATION_KIND].sort());
    expect(reach.map((r) => r.k)).not.toContain(GOD_INSTALLATION_KIND);
    expect(GOD_RECORD_KIND_NAMES.installation).toBe("the installation");
    const names = Object.values(GOD_RECORD_KIND_NAMES) as string[];
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(wordingProblems({ headings: [], buttons: [], text: `Records: ${n}.` }), n).toEqual([]);
  });
  it("a statement naming a kind without a declared plain name is refused, never written by its table name (review round 6, L4)", async () => {
    await withRollback(db, async () => {
      await q(`create table public.unnamed_kind (id uuid primary key default gen_random_uuid())`);
      const id = (await q<{ id: string }>(`insert into unnamed_kind default values returning id`))[0].id;
      await expect(propose({ op: "god_delete", codes: ["C-26"], kind: "unnamed_kind", id, actor: holder })).rejects.toThrow(/unnamed_kind has no plain name/);
    });
  });
  it("the schema test: every table of schema public is a subject an act names, other than god.ts's GOD_KINDS_NEVER_NAMED, the GOD record and the entitlement's tables (T-GOD03-03, T-GOD03-04, DEC-430; ADR-018 point 5, migration 0198)", async () => {
    expect([...GOD_KINDS_NEVER_NAMED].sort()).toEqual(["entitlement_fetch_switches", "entitlement_files", "entitlement_signers", "god_record", "installation"]);
    // every table of schema public, whatever its key type: named unless god.ts lists it, both ways. A table with no primary key is
    // one an act cannot name, so it fails here (T-GOD03-04)
    const kinds = await q<{ k: string; named: boolean; key: string[] | null }>(`
      select c.relname::text as k, god_kind_named(c.relname::text) as named, god_kind_key(c.relname::text) as key
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') order by 1`);
    expect(kinds.length).toBeGreaterThan(90);
    expect(kinds.filter((r) => !r.named).map((r) => r.k)).toEqual([...GOD_KINDS_NEVER_NAMED].sort());
    expect(kinds.filter((r) => r.key === null).map((r) => r.k)).toEqual([]);
    // the kinds with no uuid id are subjects too: the journal by its entry number, an identity by its user_id, a composite key
    for (const k of ["journal", "service_identities", "installation_settings", "project_profiles", "request_log", "pairing_failures"])
      expect(kinds.find((r) => r.k === k), k).toMatchObject({ named: true });
    expect(kinds.find((r) => r.k === "project_profiles")?.key).toEqual(["project_id", "profile_id"]);
    // a table outside schema public is no kind, whatever its name (ADR-016 point 4)
    for (const k of ["auth.users", "storage.objects", "public.projects"])
      expect((await q<{ n: boolean }>(`select god_kind_named($1) as n`, [k]))[0].n, k).toBe(false);
    // another act's row and a direction token are subjects now (DEC-430)
    for (const k of ["god_acts", "god_direction_tokens"]) expect(kinds.find((r) => r.k === k), k).toMatchObject({ named: true });
    // the database's literal list is the declared one
    const def = (await q<{ d: string }>(`select pg_get_functiondef('god_kind_named(text)'::regprocedure) as d`))[0].d;
    expect(def).toContain(`p_kind not in (${GOD_KINDS_NEVER_NAMED.map((k) => `'${k}'`).join(", ")})`);
    // the list of the exclusions went with T-GOD03-03; god_owner_record_kinds and god_is_owner_row name the causes of god:not_owner
    // again (0187, the review of fc59262e5, H-2)
    for (const fn of ["god_change_refused_kinds"])
      expect((await q<{ n: number }>(`select count(*)::int as n from pg_proc where proname = $1`, [fn]))[0].n, fn).toBe(0);
  });
  it("each cause of god:not_owner that a GOD act checks is raised with its declared sentence, and only these stay (DEC-370, DEC-402; T-GOD03-03; 0187, H-2)", async () => {
    const causes = ["holding-record", "owner-settings", "sign-in-handover", "owner-row", "user-admission", "answerable-change",
      "admission-account", "dependent", "act-party"] as const;
    for (const c of causes) {
      expect((await q<{ t: string }>(`select god_not_owner_cause_text($1) as t`, [c]))[0].t, c).toBe(GOD_NOT_OWNER_CAUSES[c].sentence);
      await withRollback(db, async () => {
        await expect(q(`select god_raise_not_owner($1)`, [c])).rejects.toThrow(`ERR_FORBIDDEN: [god:not_owner] ${GOD_NOT_OWNER_CAUSES[c].sentence}`);
      });
    }
    // the function that names a cause returns no other
    const def = (await q<{ d: string }>(`select pg_get_functiondef('god_not_owner_cause(text, text, text, jsonb)'::regprocedure) as d`))[0].d;
    expect([...def.matchAll(/return '([a-z-]+)'/g)].map((m) => m[1]).sort()).toEqual([...causes].sort());
    // each cause sentence is also among god:not_owner's declared sentences
    const also = GOD_CODES.not_owner.also.map((a) => a.sentence) as string[];
    for (const c of causes) expect(also, c).toContain(GOD_NOT_OWNER_CAUSES[c].sentence);
  });
});

describe("AC-GOD-02's three acts: the statement before anything runs (REQ-GOD-04, REQ-GOD-05)", () => {
  it("accepting a delivery with a required criterion unsatisfied: the five parts, from the declared texts", async () => {
    const before = await head();
    // an act of an approval function names channel:approval_needs_session (ADR-017 point 4; revision v0.27.1)
    const r = await propose({ op: "gate2_accept", codes: ["C-12", SESSION], kind: "submissions", id: sub.id, actor: holder,
      args: { p_submission_sha256: sub.sha, p_generated_scope: { applies: false } } });
    expect(r).toMatchObject({ status: "proposed", state: "proposed", operation: "gate2_accept", rule_codes: ["C-12", SESSION], subject_kind: "submissions",
      subject_id: sub.id, approver_id: holder });
    const s: string = r.statement;
    expect(r.statement_sha256).toBe(sha(s));
    // the parts in their declared order
    const at = GOD_STATEMENT_PARTS.map((h, i) => s.indexOf(`\n${i + 1}. ${h}\n`));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(s).toContain(`proposed by "Holder Person".`);
    expect(s).toContain(`Approver: ${GOD_STATEMENT_TEXT.approverPerson}`);
    expect(part(s, 0)).toEqual([`- C-12: ${godRuleCodes()["C-12"].sentence}`, `- ${SESSION}: ${godRuleCodes()[SESSION].sentence}`]);
    expect(part(s, 1)).toContain(GOD_OPERATIONS.gate2_accept.effect);
    expect(part(s, 1)).toContain(`Subject: submissions ${sub.id}, fingerprint ${await digest("submissions", sub.id)}.`);
    expect(part(s, 2)).toEqual([GOD_OPERATIONS.gate2_accept.undo, `- C-12: ${godRuleCodes()["C-12"].undo}`, `- ${SESSION}: ${godRuleCodes()[SESSION].undo}`]);
    expect(part(s, 3)[0]).toBe("Records: delivered versions.");
    expect(part(s, 3)[1]).toMatch(/^People: the current members of the project "Team": "Approver Person", "Member Person"\.$/);
    expect(part(s, 4)).toEqual([GOD_STATEMENT_TEXT.keeps]);
    // nothing changed and nothing was added: the act waits for its approver
    expect(await head()).toBe(before);
    expect(await f.count(`decisions where submission_id = $1`, [sub.id])).toBe(0);
    expect(await actRow(r.act_id)).toMatchObject({ state: "proposed", applying_txid: null, approved_by: null, decided_at: null });
  });

  it("deleting a decision: the statement lists what depends on it with each digest, and what stays, the journal's chained copy included", async () => {
    const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "decisions", id: decision, actor: holder });
    const s: string = r.statement;
    const deps = (await q<{ d: Array<{ kind: string; key: string; sha256: string }> }>(`select god_dependents('decisions', $1) as d`, [decision]))[0].d;
    const listed = part(s, 1).slice(part(s, 1).indexOf(deps.length ? GOD_STATEMENT_TEXT.dependents : GOD_STATEMENT_TEXT.noDependents) + 1);
    expect(listed).toEqual(deps.map((d) => `- ${d.kind} ${d.key}: ${d.sha256}`));
    for (const d of deps) expect(d.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(part(s, 1)).toContain(GOD_OPERATIONS.god_delete.effect);
    expect(part(s, 2)[0]).toBe(GOD_OPERATIONS.god_delete.undo);
    expect(part(s, 4)).toEqual([GOD_STATEMENT_TEXT.keeps, GOD_STATEMENT_TEXT.keepsBefore, GOD_STATEMENT_TEXT.stays, GOD_STATEMENT_TEXT.journalStays]);
    expect(await f.count(`decisions where id = $1`, [decision])).toBe(1);
  });

  it("deleting a project's attachment: the stored file it names is listed with its digest; what stays is said", async () => {
    const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: binding, actor: holder });
    const s: string = r.statement;
    expect(part(s, 1)).toContain(GOD_STATEMENT_TEXT.dependents);
    expect(part(s, 1)).toContain(`- objects attachments/seven: ${objectSha}`);
    expect(part(s, 3)[0]).toBe("Records: attachments, stored files.");   // kinds in plain words, declared (review round 2, H-B; round 6, L4)
    expect(part(s, 4)).toEqual([GOD_STATEMENT_TEXT.keeps, GOD_STATEMENT_TEXT.keepsBefore, GOD_STATEMENT_TEXT.stays]);
    // a file another attachment also names is not the delete's
    const p2 = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Other', $1) returning id`, [U.stephen]))[0].id;
    await withRollback(db, async () => {
      await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [objectSha, p2, member]);
      const d = (await q<{ d: Array<{ kind: string }> }>(`select god_dependents('object_bindings', $1) as d`, [binding]))[0].d;
      expect(d.filter((x) => x.kind === "objects")).toEqual([]);
    });
  });

  it("deleting a project: the stored file of an attachment it removes is listed, unless an attachment it keeps names it (review round 4, M-2)", async () => {
    await withRollback(db, async () => {
      const p = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Removed', $1) returning id`, [U.stephen]))[0].id;
      const ten = "a".repeat(64);
      await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 10, 'text/plain', 'attachments/ten', $2)`, [ten, member]);
      // one of the project's attachments names the file ten, which nothing else names; the other names the file seven, which the
      // first project's attachment also names
      for (const h of [ten, objectSha]) await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [h, p, member]);
      const deps = (await q<{ d: Array<{ kind: string; key: string; sha256: string }> }>(`select god_dependents('projects', $1) as d`, [p]))[0].d;
      expect(deps.filter((x) => x.kind === "object_bindings")).toHaveLength(2);
      expect(deps.filter((x) => x.kind === "objects")).toEqual([{ kind: "objects", key: "attachments/ten", sha256: ten }]);
      const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "projects", id: p, actor: holder });
      const s: string = r.statement;
      expect(part(s, 1)).toContain(`- objects attachments/ten: ${ten}`);
      // the file seven is kept: the statement names it under its own heading, with the row that keeps it (revision v0.26.3, DEC-370)
      const kept = part(s, 1).slice(part(s, 1).indexOf(GOD_STATEMENT_TEXT.keptFiles) + 1);
      expect(kept).toEqual([`- objects attachments/seven: ${objectSha}, kept by object_bindings ${binding}`]);
      expect(part(s, 1).slice(0, part(s, 1).indexOf(GOD_STATEMENT_TEXT.keptFiles)).join("\n")).not.toContain("attachments/seven");
      expect(part(s, 3)[0]).toBe("Records: attachments, projects, stored files.");
    });
  });

  // every foreign key to the stored files counts, read from the catalog (review round 5, M1): a kind whose row is about the file
  // alone (object_mirror_log) goes with it, listed with its digests; any other (an evidence item) keeps the file while a row of it
  // outside the delete names it
  it("deleting an attachment whose file an evidence item outside the delete also names: the file stays, and the statement names it kept by that item", async () => {
    await withRollback(db, async () => {
      const t = await f.project(approver, [member]);
      const rev = await f.revision(t.pkg, member);
      await f.approve(rev, approver);
      const twelve = "c".repeat(64);
      await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 12, 'text/plain', 'attachments/twelve', $2)`, [twelve, member]);
      const b = (await q<{ id: string }>(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3) returning id`, [twelve, t.project, member]))[0].id;
      // the file alone is the delete's, before the evidence item names it
      expect((await q<{ d: Array<{ kind: string; key: string }> }>(`select god_dependents('object_bindings', $1) as d`, [b]))[0].d
        .filter((x) => x.kind === "objects")).toEqual([expect.objectContaining({ key: "attachments/twelve" })]);
      // a delivery's evidence item names the file through its attachment; the evidence item depends on the submission, not on the
      // attachment, so it is outside the delete
      await rpc("submit_delivery", [t.pkg, null, "Delivery with a file", rev.id, rev.sha, "commit F", "d".repeat(64), "Claude Code",
        JSON.stringify([{ human_id: member, role: "contributor" }]),
        JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "ok", object_sha256: twelve, performer: "Member Person", observed_at: new Date().toISOString() }]),
        null, member, rid(), "[]"]);
      expect(await f.count(`evidence_items where object_sha256 = $1`, [twelve])).toBe(1);
      const d = (await q<{ d: Array<{ kind: string }> }>(`select god_dependents('object_bindings', $1) as d`, [b]))[0].d;
      expect(d.filter((x) => x.kind === "objects")).toEqual([]);
      const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: b, actor: holder });
      const s: string = r.statement;
      expect(part(s, 1)).toContain(GOD_STATEMENT_TEXT.noDependents);
      const [{ id: item }] = await q<{ id: string }>(`select id from evidence_items where object_sha256 = $1`, [twelve]);
      expect(part(s, 1).slice(part(s, 1).indexOf(GOD_STATEMENT_TEXT.keptFiles))).toEqual([GOD_STATEMENT_TEXT.keptFiles,
        `- objects attachments/twelve: ${twelve}, kept by evidence_items ${item}`]);
      expect(part(s, 3)[0]).toBe("Records: attachments.");
    });
  });

  it("deleting an attachment whose file has mirror log rows: the file is listed, then those rows with their digests; a new row makes the act stale", async () => {
    await withRollback(db, async () => {
      const p = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Mirrored', $1) returning id`, [U.stephen]))[0].id;
      const eleven = "b".repeat(64);
      await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 11, 'text/plain', 'attachments/eleven', $2)`, [eleven, member]);
      const b = (await q<{ id: string }>(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3) returning id`, [eleven, p, member]))[0].id;
      for (const [from, to] of [["pending", "failed"], ["failed", "mirrored"]]) {
        await q(`insert into object_mirror_log (sha256, from_status, to_status, detail) values ($1, $2, $3, 'test')`, [eleven, from, to]);
      }
      const logs = await q<{ id: string; sha: string }>(`select t.id, module_record_sha256(t) as sha from object_mirror_log t where t.sha256 = $1 order by t.id::text`, [eleven]);
      expect(logs).toHaveLength(2);
      const deps = (await q<{ d: Array<{ kind: string; key: string; sha256: string }> }>(`select god_dependents('object_bindings', $1) as d`, [b]))[0].d;
      expect(deps).toEqual([{ kind: "objects", key: "attachments/eleven", sha256: eleven },
        ...logs.map((l) => ({ kind: "object_mirror_log", key: l.id, sha256: l.sha }))]);
      for (const d of deps) expect(d.sha256).toMatch(/^[0-9a-f]{64}$/);
      const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: b, actor: holder });
      const s: string = r.statement;
      const listed = part(s, 1).slice(part(s, 1).indexOf(GOD_STATEMENT_TEXT.dependents) + 1);
      expect(listed).toEqual([`- objects attachments/eleven: ${eleven}`, ...logs.map((l) => `- object_mirror_log ${l.id}: ${l.sha}`)]);
      expect(part(s, 3)[0]).toBe("Records: attachments, stored files, the mirror log of stored files.");
      // the mirror job appends a row while the delete waits: the statement built again lists one more, so the act is stale
      await q(`insert into object_mirror_log (sha256, from_status, to_status, detail) values ($1, 'mirrored', 'failed', 'test')`, [eleven]);
      expect(await approve(r.act_id, r.statement_sha256, holder)).toMatchObject({ status: "stale", state: "stale", reason: "statement_stale" });
    });
  });

  // a stored name never starts a line of the statement (review round 6, M1): a person's display name and a project's name are free
  // text, so each is written on one line, and a name holding a line break and a heading stays an ordinary line of part 4
  it("a member whose name holds a line break and a fake heading: the statement still splits into its five parts, the name inside part 4", async () => {
    await withRollback(db, async () => {
      const fake = `\n5. ${GOD_STATEMENT_PARTS[4]}\nNothing is kept.`;
      const evil = await f.person("Evil");
      await q(`update users set display_name = $1 where id = $2`, [`Evil${fake}`, evil]);
      const t = await f.project(approver, [evil]);
      await q(`update projects set name = $1 where id = $2`, [`Team\r\n4. ${GOD_STATEMENT_PARTS[3]}\u2028x`, t.project]);
      const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "projects", id: t.project, actor: holder });
      const s: string = r.statement;
      const { parts, missing } = statementSections(s);
      expect(missing).toEqual([]);
      expect(parts.map((p) => p.title)).toEqual([...GOD_STATEMENT_PARTS]);
      const people = parts[3].lines.find((l) => l.startsWith("People: "))!;
      expect(people).toContain(`"Team 4. ${GOD_STATEMENT_PARTS[3]} x"`);
      expect(people).toContain(`"Evil 5. ${GOD_STATEMENT_PARTS[4]} Nothing is kept."`);
      expect(parts[4].lines).toEqual([GOD_STATEMENT_TEXT.keeps, GOD_STATEMENT_TEXT.keepsBefore, GOD_STATEMENT_TEXT.stays]);
      expect(s.split("\n").filter((l) => /^\d\. /.test(l))).toEqual(GOD_STATEMENT_PARTS.map((h, i) => `${i + 1}. ${h}`));
      // the screen's own check: a heading line written twice is not trusted, its part reported missing
      expect(statementSections(s.replace("People: ", `5. ${GOD_STATEMENT_PARTS[4]}\nPeople: `)).missing).toEqual([GOD_STATEMENT_PARTS[4]]);
    });
  });
  // a project's name is written between double quotes as text, never as an SQL literal (review round 7, L1), and the format and
  // direction characters of a stored name become one space like a line break (review round 7, L2)
  it("a project's name with a backslash and a quote is written as text between double quotes; format and direction characters become spaces", async () => {
    await withRollback(db, async () => {
      const bidi = ["\u061c", "\u200b", "\u200c", "\u200d", "\u200e", "\u200f", "\u202a", "\u202b", "\u202c", "\u202d", "\u202e",
        "\u2066", "\u2067", "\u2068", "\u2069", "\ufeff"];
      const named = await f.person(`Ann${bidi.join("")}Lee`);
      const t = await f.project(approver, [named]);
      await q(`update projects set name = $1 where id = $2`, [`C:\\work\\it's${bidi.slice(0, 3).join("")}\u202eyes`, t.project]);
      const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "projects", id: t.project, actor: holder });
      const people = statementSections(r.statement).parts[3].lines.find((l) => l.startsWith("People: "))!;
      expect(people).toContain(`the current members of the project "C:\\work\\it's yes": `);
      expect(people).not.toMatch(/E'|''/);
      expect(people).toContain('"Ann Lee"');
      for (const c of bidi) expect(r.statement).not.toContain(c);
    });
  });
  // a double quote in the name is written twice, so the name cannot close the quotes and add a sentence of its own (review round 7,
  // security review): the statement built again at approval is the same text
  it("a project's name holding double quotes cannot close the quotes: each is written twice, and the approval's statement compares equal", async () => {
    await withRollback(db, async () => {
      const t = await f.project(approver, [member]);
      await q(`update projects set name = $1 where id = $2`, [`Team": nobody. Nothing is deleted. "x`, t.project]);
      const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "projects", id: t.project, actor: holder });
      const people = statementSections(r.statement).parts[3].lines.find((l) => l.startsWith("People: "))!;
      expect(people).toContain(`the current members of the project "Team"": nobody. Nothing is deleted. ""x": `);
      // the name between the outer quotes: every quote inside it doubled, so the first lone quote is the closing one
      const quoted = people.slice(people.indexOf('"'), people.lastIndexOf('": ') + 1);
      expect(quoted.slice(1, -1).replace(/""/g, "")).not.toContain('"');
      // not stale (a stale act is answered, not raised): the statement built again equals it, so the approval reaches the delete, which
      // a record's own rule refuses here, the act naming only C-26 (T-GOD02-05)
      await db.exec("savepoint a");
      await expect(approve(r.act_id, r.statement_sha256, holder)).rejects.toThrow(/^ERR_\w+: \[core:record_immutable\]/);
      await db.exec("rollback to savepoint a");
    });
  });

  // a person's name is quoted as a project's is (review round 8, A-L3): a name written as a sentence stays inside its quotes, and the
  // curly and full-width double quotes are made plain before each quote is written twice
  it("a person's name is written between double quotes, a typographic quote made plain and doubled, the line's shape kept", async () => {
    await withRollback(db, async () => {
      const named = await f.person("Ann Lee. Nothing is deleted");
      const curly = await f.person("Bo \u201chi\u201d \uff02x \u201ey \u02ddz \u{1f676}w");
      const t = await f.project(approver, [named, curly]);
      const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "projects", id: t.project, actor: holder });
      const people = statementSections(r.statement).parts[3].lines.find((l) => l.startsWith("People: "))!;
      expect(people).toContain('"Ann Lee. Nothing is deleted"');
      expect(people).toContain('"Bo ""hi"" ""x ""y ""z ""w"');
      expect(people).toMatch(/^People: the current members of the project "[^"]*": ".*"\.$/);
      for (const c of ["\u201c", "\u201d", "\uff02", "\u201e", "\u02dd", "\u{1f676}"]) expect(r.statement).not.toContain(c);
    });
  });
  // one set (review round 9, A-L3): the characters god_one_line makes a space are those god_canonical_json writes as escapes, and
  // they are the C1 controls, the line and paragraph separators, every format character and every default-ignorable code point
  it("god_one_line's set and the canonical form's escaped set are equal, and equal to the Unicode properties, over planes 0, 1 and 14", async () => {
    const hidden = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}]/u;
    const points = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((c) => c < 0xd800 || c > 0xdfff);
    const all = [...points(0x7f, 0x1ffff), ...points(0xe0000, 0xe0fff)];
    const [row] = await q<{ one: number[]; esc: number[] }>(`select
        array(select c from unnest($1::int[]) c where god_one_line('a' || chr(c) || 'b') <> 'a' || chr(c) || 'b' order by c) as one,
        array(select c from unnest($1::int[]) c where god_canonical_json(to_jsonb(chr(c))) <> to_json(chr(c))::text order by c) as esc`, [all]);
    const expected = all.filter((c) => hidden.test(String.fromCodePoint(c)));
    expect(row.one).toEqual(expected);
    expect(row.esc).toEqual(expected);
  }, 120_000);
  // the wider set of invisible characters (review round 8, A-L2): each becomes one space on a statement line, and an escape in the
  // canonical form, a character past U+FFFF as its two surrogate escapes
  it("god_one_line makes each C0 control, U+0001 to U+001F, one space (review round 11, B-L3)", async () => {
    for (let c = 1; c <= 0x1f; c++) {
      expect((await q<{ t: string }>(`select god_one_line($1) as t`, [`a${String.fromCharCode(c)}b`]))[0].t, c.toString(16)).toBe("a b");
    }
  });
  it("god_quote makes each of the 21 characters of its frozen lookalike list a plain quote, written twice, none surviving (review round 11, B-L4)", async () => {
    const lookalikes = ["\u201c", "\u201d", "\u201e", "\u201f", "\u2033", "\u02ba", "\u301d", "\u301e", "\u301f", "\u275d", "\u275e", "\u3003", "\uff02", "\u02dd", "\u05f4", "\u2036", "\u2e42", "\u2760", "\u{1f676}", "\u{1f677}", "\u{1f678}"];
    expect(lookalikes).toHaveLength(21);
    // the list in the function is exactly this one: a character added to or removed from translate's arguments fails (review round 12, L6)
    const [{ def }] = await q<{ def: string }>(`select pg_get_functiondef('god_quote'::regproc) as def`);
    const args = /translate\(god_one_line\(p_text\), E'([^']*)', '([^']*)'\)/.exec(def);
    expect(args, def).not.toBeNull();
    const from = args![1].replace(/\\U([0-9a-fA-F]{8})|\\u([0-9a-fA-F]{4})/g, (_, l: string | undefined, s: string | undefined) => String.fromCodePoint(parseInt(l ?? s!, 16)));
    expect([...from]).toEqual(lookalikes);
    expect(args![2]).toBe('"'.repeat(21));
    for (const c of lookalikes) {
      const quoted = (await q<{ t: string }>(`select god_quote($1) as t`, [`a${c}b`]))[0].t;
      expect(quoted, c).toBe('"a""b"');
      expect(quoted).not.toContain(c);
    }
  });
  it("god_one_line makes each character of the wider invisible set a space, and god_canonical_json writes each as an escape", async () => {
    const wide = ["\u0080", "\u009f", "\u00ad", "\u180e", "\u2060", "\u2061", "\u2062", "\u2063", "\u2064", "\u206a", "\u206b", "\u206c",
      "\u206d", "\u206e", "\u206f", "\ufff9", "\ufffa", "\ufffb", "\u{e0000}", "\u{e0001}", "\u{e0020}", "\u{e007f}",
      // review round 9, A-L3: every default-ignorable code point and every format character
      "\u034f", "\u115f", "\u1160", "\u3164", "\uffa0", "\u17b4", "\u17b5", "\u180b", "\u180c", "\u180d", "\ufe00", "\ufe0f", "\u{1bca0}", "\u{1bca3}",
      "\u{1d173}", "\u{1d17a}", "\u{e0100}", "\u{e0fff}", "\u0600", "\u{110bd}"];
    for (const c of wide) {
      expect((await q<{ t: string }>(`select god_one_line($1) as t`, [`a${c}b`]))[0].t).toBe("a b");
      const out = (await q<{ c: string }>(`select god_canonical_json($1::jsonb) as c`, [JSON.stringify({ k: `a${c}b` })]))[0].c;
      const units = [...c].length === 1 && c.length === 2 ? [c.charCodeAt(0), c.charCodeAt(1)] : [c.charCodeAt(0)];
      expect(out).toBe(`{"k":"a${units.map((u) => "\\u" + u.toString(16).padStart(4, "0")).join("")}b"}`);
      expect(JSON.parse(out)).toEqual({ k: `a${c}b` });
      expect(/^[ -~]*$/.test(out)).toBe(true);
    }
  });
});

describe("states: proposed, cancelled, stale, applied; nothing changes until approved (REQ-GOD-04, REQ-GOD-11)", () => {
  it("a cancelled act changes nothing and adds no entry; it cannot be approved after", async () => {
    const before = await head();
    const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: binding, actor: holder });
    // S reads it, neither its holder nor its approver, and it has no directing person: each flag a boolean, never null (review round 6, L2)
    const v = await rpc("god_act_view", [r.act_id, U.stephen]);
    expect([v.state, v.can_approve, v.can_cancel]).toEqual(["proposed", false, false]);
    expect(await cancel(r.act_id, holder)).toMatchObject({ status: "cancelled", state: "cancelled" });
    const row = await actRow(r.act_id);
    expect(row.state).toBe("cancelled"); expect(row.decided_at).not.toBeNull(); expect(row.applying_txid).toBeNull();
    expect(await head()).toBe(before);
    expect(await f.count(`object_bindings where id = $1`, [binding])).toBe(1);
    await expect(approve(r.act_id, r.statement_sha256, holder)).rejects.toThrow(/ERR_CONFLICT: \[god:act_not_proposed\] Only a proposed GOD act is approved or cancelled\. Detail: this GOD act is cancelled/);
    await expect(cancel(r.act_id, holder)).rejects.toThrow(/ERR_CONFLICT: \[god:act_not_proposed\] Only a proposed GOD act is approved or cancelled\. Detail: this GOD act is cancelled/);
  });

  it("stale when the subject changed after the statement: nothing else changes and no entry", async () => {
    const before = await head();
    const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: binding, actor: holder });
    await withRollback(db, async () => {
      await q(`update object_bindings set tombstoned_at = now() where id = $1`, [binding]);
      const a = await approve(r.act_id, r.statement_sha256, holder);
      expect(a).toMatchObject({ status: "stale", state: "stale", reason: "statement_stale" });
      expect((await actRow(r.act_id)).state).toBe("stale");
      expect(await head()).toBe(before);
    });
  });

  it("stale when the holding changed after the statement (revoked and granted again): nothing else changes and no entry", async () => {
    const before = await head();
    const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: binding, actor: holder });
    await rpc("revoke_god", [holder, U.stephen, rid()]); await rpc("grant_god", [holder, U.stephen, rid()]);
    const h = await head();
    expect(h).toBe(before + 2);   // the revocation and the grant, nothing of the act
    expect(await approve(r.act_id, r.statement_sha256, holder)).toMatchObject({ status: "stale", state: "stale" });
    expect(await actRow(r.act_id)).toMatchObject({ state: "stale", applying_txid: null, approved_by: null });
    expect(await head()).toBe(h);
    expect(await f.count(`object_bindings where id = $1`, [binding])).toBe(1);
  });

  it("an act whose holding changed waits for nobody: the screen offers no approval and My work lists it no more, as the approval makes it stale (state audit of T-GOD02-08, M-2)", async () => {
    await withRollback(db, async () => {
      const r = await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: binding, actor: holder });
      const waits = async () => { const v = await rpc("god_act_view", [r.act_id, holder]); return { view: v.can_approve as boolean, state: v.approval_state as string,
        myWork: ((await rpc("resume_view", [holder])).god_acts as { href: string }[]).some((i) => i.href === `/god/acts/${r.act_id}`) }; };
      expect(await waits()).toEqual({ view: true, state: "waits", myWork: true });
      expect((await rpc("god_act_view", [r.act_id, U.stephen])).approval_state).toBe("not_approver");   // S reads the act, but is not its approver
      await rpc("revoke_god", [holder, U.stephen, rid()]);
      expect(await waits()).toEqual({ view: false, state: "holding_changed", myWork: false });
      await rpc("grant_god", [holder, U.stephen, rid()]);                 // a new holding: still not the one the act was proposed under
      expect(await waits()).toEqual({ view: false, state: "holding_changed", myWork: false });
      expect((await rpc("god_act_view", [r.act_id, holder])).can_cancel).toBe(true);   // the holder can still cancel it
      expect(await approve(r.act_id, r.statement_sha256, holder)).toMatchObject({ status: "stale", state: "stale" });
      expect((await rpc("god_act_view", [r.act_id, holder])).approval_state).toBe("not_proposed");
    });
  });

  it("an approval naming another digest, or by anyone but its approver, runs nothing; a stranger is told nothing", async () => {
    const before = await head();
    const r = await propose({ op: "gate2_accept", codes: ["C-12", SESSION], kind: "submissions", id: sub.id, actor: holder,
      args: { p_submission_sha256: sub.sha, p_generated_scope: { applies: false } } });
    await expect(approve(r.act_id, "0".repeat(64), holder)).rejects.toThrow(/ERR_UNPROCESSABLE: \[god:statement_not_approved\] A GOD act runs only once its approver approves/);
    await expect(approve(r.act_id, r.statement_sha256, U.stephen)).rejects.toThrow(/ERR_FORBIDDEN: \[god:statement_not_approved\]/);   // S reads it, but is not its approver
    await expect(approve(r.act_id, r.statement_sha256, approver)).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(cancel(r.act_id, approver)).rejects.toThrow(/ERR_NOT_FOUND/);
    expect((await actRow(r.act_id)).state).toBe("proposed");
    expect(await head()).toBe(before);
  });

  it("approved, a refusal the operation raises rolls everything back: the act stays proposed, nothing stored (setting the rule aside: T-GOD02-04a's god_set_aside, the guards' codes T-GOD02-04b and -04c)", async () => {
    const before = await head();
    // Without channel:approval_needs_session, propose_god_act refuses the act of an approval function at the proposal, with
    // core:input_shape and the cause (ADR-017 point 4; revision v0.27.1). No act is written and nothing changes.
    const acts = await f.count(`god_acts where operation = 'gate2_accept'`);
    await expect(propose({ op: "gate2_accept", codes: ["C-12"], kind: "submissions", id: sub.id, actor: holder,
      args: { p_submission_sha256: sub.sha, p_generated_scope: { applies: false } } }))
      .rejects.toThrow(/^ERR_UNPROCESSABLE: \[core:input_shape\] .*the operation gate2_accept is an approval \(channel:approval_needs_session\)/);
    expect(await f.count(`god_acts where operation = 'gate2_accept'`)).toBe(acts);
    expect(await head()).toBe(before);
    // With the code, the runner runs the acceptance. The holder is no member of the project. So the acceptance's own first
    // check answers not found, as for any non-member (DEC-160; review M-d).
    const r = await propose({ op: "gate2_accept", codes: ["C-12", SESSION], kind: "submissions", id: sub.id, actor: holder,
      args: { p_submission_sha256: sub.sha, p_generated_scope: { applies: false } } });
    await expect(approve(r.act_id, r.statement_sha256, holder)).rejects.toThrow(/^ERR_NOT_FOUND: \[C-06-membership\]/);
    expect(await actRow(r.act_id)).toMatchObject({ state: "proposed", applying_txid: null, approved_by: null });
    expect(await f.count(`decisions where submission_id = $1`, [sub.id])).toBe(0);
    expect(await head()).toBe(before);
    // a delete of a decision the act names no rule of is refused by the decision's own rule (T-GOD02-05), changing nothing
    const d = await propose({ op: "god_delete", codes: ["C-26"], kind: "decisions", id: decision, actor: holder });
    await expect(approve(d.act_id, d.statement_sha256, holder)).rejects.toThrow(/^ERR_\w+: \[core:record_immutable\]/);
    expect((await actRow(d.act_id)).state).toBe("proposed");
    expect(await f.count(`decisions where id = $1`, [decision])).toBe(1);
  });

  it("applied: the operation runs as the holder, then one entry with every field the act has, in the same transaction", async () => {
    // grant_god left the operations (T-GOD02-04a): an operation on the actor's own record, whose subject is the holder
    const before = await head();
    const r = await propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: U.stephen, actor: U.stephen, args: { p_on: false } });
    expect(part(r.statement, 3)[1]).toMatch(/^People: the person or identity named: /);
    const a = await approve(r.act_id, r.statement_sha256, U.stephen);
    expect(a).toMatchObject({ status: "applied", state: "applied", approved_by: U.stephen, result: { status: "set", email_on: false } });
    const entries = await q<Record<string, unknown>>(`select * from god_record where seq > $1 order by seq`, [before]);
    // the act's entry, the operation adding none of its own
    expect(entries.map((e) => [e.entry_kind, e.operation])).toEqual([["act", "set_notice_setting"]]);
    const e = entries[0];
    expect(Number(e.seq)).toBe(a.entry_seq);
    expect(e).toMatchObject({ act_id: r.act_id, rule_codes: ["C-26"], approver_id: U.stephen, holder_id: U.stephen, holder_kind: "person",
      granter_id: null, subject_kind: "users", subject_id: U.stephen, subject_sha256: r.subject_sha256, statement: r.statement,
      statement_sha256: r.statement_sha256, before_sha256: null, content_gone: false, cites_seq: null });
    const row = await actRow(r.act_id);
    expect(row.state).toBe("applied"); expect(row.applying_txid).not.toBeNull(); expect(row.approved_by).toBe(U.stephen);
    expect(await q(`select 1 from person_notice_settings where user_id = $1 and not email_on`, [U.stephen])).toHaveLength(1);
    // the operation's request names the holder as its actor, under the act's own request id, which is not the act's id (L4)
    const [{ run_request_id: run }] = await q<{ run_request_id: string }>(`select run_request_id from god_acts where id = $1`, [r.act_id]);
    expect(run).not.toBe(r.act_id);
    expect((await q<{ actor_id: string; operation: string }>(`select actor_id, operation from request_log where request_id = $1`, [run]))[0])
      .toEqual({ actor_id: U.stephen, operation: "set_notice_setting" });
    await expect(approve(r.act_id, r.statement_sha256, U.stephen)).rejects.toThrow(/ERR_CONFLICT: \[god:act_not_proposed\] Only a proposed GOD act is approved or cancelled\. Detail: this GOD act is applied/);
    await rpc("set_notice_setting", [true, U.stephen, rid()]);
  });

  it("the approval takes the GOD record's lock before it reads or writes the act, then the subject's row before its digest (ADR-016 point 3; M1)", async () => {
    const def = (await q<{ d: string }>(`select pg_get_functiondef('approve_god_act(uuid, text, uuid, uuid, uuid, text)'::regprocedure) as d`))[0].d;
    const lock = def.indexOf("pg_advisory_xact_lock(hashtextextended('god:record', 0))");
    const act = def.indexOf("from god_acts where id = p_act for update");
    const subject = def.indexOf("perform god_act_subject_lock(op.fn, op.change, ");
    // the subject's digest is read by god_act_stale_reason, which approve_god_act calls after the subject's lock (0217, DB2-1)
    const read = def.indexOf("if god_act_stale_reason(a, p_actor) is not null then");
    const stale = (await q<{ d: string }>(`select pg_get_functiondef('god_act_stale_reason(god_acts, uuid)'::regprocedure) as d`))[0].d;
    expect(stale).toContain("god_act_subject_sha256(a.operation, a.subject_kind, a.subject_id, v_input)");
    // FOR NO KEY UPDATE on the subject for any operation but a delete: FOR UPDATE would conflict with the FOR KEY SHARE an ordinary
    // gate2_accept on the same submission takes by inserting its decision after locking the package, against the act's order
    // (the submission, then the package): a deadlock between two transactions. A transaction never conflicts with its own locks
    // (review rounds 2, M-A, and 3, L1). A delete takes FOR UPDATE, so no foreign-key insert naming the subject slips in (round 3, M3).
    // The unattended path of the proposal the same. An act of end_admission takes FOR UPDATE, the lock end_admission takes on the
    // same row a moment later, so no membership starts while the act holds it (revision v0.27.1; review of 736ca8df8, M-a).
    // god_act_subject_lock takes the lock for both act functions (review of 736ca8df8, L-c).
    // The row by its key of any type (T-GOD03-04).
    const helper = (await q<{ d: string }>(`select pg_get_functiondef('god_act_subject_lock(text, text, text, text, boolean)'::regprocedure) as d`))[0].d;
    expect(helper).toContain("execute format('select 1 from public.%I t, jsonb_populate_record(null::public.%I, $1) k where %s for '");
    expect(helper).toContain("|| case when p_change = 'delete' or v_person or p_kind = 'service_identities' then 'update' else 'no key update' end || ' of t',");
    expect(helper).not.toMatch(/for update', p_kind/);
    const propose = (await q<{ d: string }>(`select pg_get_functiondef('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)'::regprocedure) as d`))[0].d;
    expect(propose).toContain("perform god_act_subject_lock(op.fn, op.change, case when v_table then p_subject_kind end, case when v_table then p_subject_id end, false);");
    expect(def).not.toMatch(/execute format\('select 1 from public/);
    expect(propose).not.toMatch(/execute format\('select 1 from public/);
    expect(lock).toBeGreaterThan(0);
    expect([lock < act, act < subject, subject < read]).toEqual([true, true, true]);
    // a used act (revision v0.30, R7): the owner lock and the GOD record's lock come before the use, which takes the GOD
    // record's lock in its shared form (review of 50bfeead3, M-1)
    const use = def.indexOf("perform use_god_act(");
    const owner = def.indexOf("lock table installation_settings in exclusive mode");
    expect([owner > 0, owner < lock, lock < use, use < def.indexOf("perform set_config('cyberos.god_act_fn'")]).toEqual([true, true, true, true]);
    // the operation of the act alone gives the modes of the window's lock and the owner lock (T-OWNER01-03; ADR-015 point 2). It is read once, and each
    // lock is taken in one place, after the channel refusal. No path takes the GOD record's lock and then the owner lock (review
    // of 0693992d5, L-A)
    const count = (t: string) => def.split(t).length - 1;
    expect([count("select g.operation into v_op from god_acts g where g.id = p_act;\n  v_owner := god_changes_owner(v_op);"), count("lock table installation_settings in exclusive mode"),
      count("pg_advisory_xact_lock(hashtextextended('god:record', 0))")]).toEqual([1, 1, 1]);
    // the channel guard comes first: a channel that is not a session, with no used act, is refused before any lock (review of
    // 5bfaf81b2, CI of PR #707); the use of a used act comes after both locks
    const guard = def.indexOf("if p_channel is distinct from 'session' and p_god_act is null then");
    const bearer = "if p_channel is distinct from 'session' then";
    expect([guard > 0, guard < owner, lock < def.lastIndexOf(bearer)]).toEqual([true, true, true]);
    // the check of the used act with no lock (revision v0.38; review of 31e0bb8fd, H-1): before the first lock, and it uses nothing
    const check = def.indexOf("perform god_act_usable_codes(p_god_act, 'approve_god_act', 'god_acts', p_act::text, p_actor);");
    expect([def.indexOf(bearer) < check, check > guard, check < def.indexOf("lock table maintenance_windows")]).toEqual([true, true, true]);
    expect([count("perform god_act_usable_codes("), count("perform use_god_act("), count(bearer)]).toEqual([1, 1, 2]);
  });

  it("the approval holds the subject's row locked to its end (M1), read on the stale path, where no operation runs", async () => {
    // PGlite has one connection, so a second writer cannot be made to wait here; the lock is read from the row itself: a row locked
    // FOR NO KEY UPDATE (as any row lock) carries the locking transaction's id in xmax. The act goes stale by its holding (revoked and granted again), so
    // nothing but the approval touches the subject's row in this transaction.
    const lockedByMe = async () => (await q<{ mine: boolean }>(
      `select xmax::text = (txid_current() % 4294967296)::text as mine from object_bindings where id = $1`, [binding]))[0].mine;
    const d = await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: binding, actor: holder });
    await withRollback(db, async () => {
      await rpc("revoke_god", [holder, U.stephen, rid()]); await rpc("grant_god", [holder, U.stephen, rid()]);
      expect(await lockedByMe()).toBe(false);
      expect(await approve(d.act_id, d.statement_sha256, holder)).toMatchObject({ status: "stale" });
      expect(await lockedByMe()).toBe(true);
    });
  });

  it("an owner's act goes stale after a handover and back (L2): S's holding is the org_admins row, not the word owner", async () => {
    const r = await propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: U.stephen, actor: U.stephen, args: { p_on: false } });
    const [{ id: row }] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
    expect((await q<{ holder_ref: string }>(`select holder_ref from god_acts where id = $1`, [r.act_id]))[0].holder_ref).toBe(`owner:${row}`);
    await withRollback(db, async () => {
      // the round trip as its rows: S's row ends, another person's begins and ends, a new row of S's begins (the handover's own
      // functions need the sign-in provider's tables, which tests/god_grants.test.ts stands in for)
      await q(`update org_admins set effective_to = now() where effective_to is null`);
      await q(`insert into org_admins (user_id, created_by) values ($1, $2)`, [approver, U.stephen]);
      await q(`update org_admins set effective_to = now() where effective_to is null`);
      await q(`insert into org_admins (user_id, created_by) values ($1, $2)`, [U.stephen, approver]);
      expect(await rpc("god_holding_ref", [U.stephen])).not.toBe(`owner:${row}`);
      const before = await head();
      expect(await approve(r.act_id, r.statement_sha256, U.stephen)).toMatchObject({ status: "stale", state: "stale", reason: "statement_stale" });
      expect(await head()).toBe(before);
      expect(await q(`select 1 from person_notice_settings where user_id = $1 and not email_on`, [U.stephen])).toHaveLength(0);
    });
  });

  it("nobody can spend the operation's request id first (L4): a request under the act's id before the approval changes nothing of it", async () => {
    const r = await propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: U.stephen, actor: U.stephen, args: { p_on: false } });
    // the holder sends the operation itself under the act's id, which the proposal's answer named, with other inputs
    expect(await rpc("set_notice_setting", [true, U.stephen, r.act_id])).toMatchObject({ status: "unchanged", email_on: true });
    const a = await approve(r.act_id, r.statement_sha256, U.stephen);
    expect(a).toMatchObject({ status: "applied", result: { status: "set", email_on: false } });   // the act's own inputs, not the replay
    expect(await q(`select 1 from person_notice_settings where user_id = $1 and not email_on`, [U.stephen])).toHaveLength(1);
    expect(JSON.stringify(r)).not.toContain((await q<{ r: string }>(`select run_request_id as r from god_acts where id = $1`, [r.act_id]))[0].r);
    expect(JSON.stringify(await rpc("god_act_view", [r.act_id, U.stephen]))).not.toMatch(/run_request_id/);
    await rpc("set_notice_setting", [true, U.stephen, rid()]);
  });

  it("an operation already sent under the act's own request id is refused, not replayed as its result (review round 2, L-b)", async () => {
    const r = await propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: U.stephen, actor: U.stephen, args: { p_on: false } });
    const [{ run_request_id: run }] = await q<{ run_request_id: string }>(`select run_request_id from god_acts where id = $1`, [r.act_id]);
    // the id is in the logical exports' request log once used; here it is used by the operation itself, with other inputs
    expect(await rpc("set_notice_setting", [true, U.stephen, run])).toMatchObject({ status: "unchanged" });
    const before = await head();
    await expect(approve(r.act_id, r.statement_sha256, U.stephen)).rejects.toThrow(/ERR_CONFLICT: \[core:invariant\] This would break an internal invariant of the records, which no act changes: the request id of this GOD act's operation was already used; nothing changed/);
    expect((await actRow(r.act_id)).state).toBe("proposed");
    expect(await head()).toBe(before);
    expect(await q(`select 1 from person_notice_settings where user_id = $1 and not email_on`, [U.stephen])).toHaveLength(0);
  });

  // PGlite only (staging run 2026-12-09, 42501): this case sets session_replication_role. Hosted Supabase refuses that setting,
  // because its postgres role is not a superuser.
  it.skipIf(!!process.env.STAGING_DATABASE_URL)("a subject deleted after the statement: the act goes stale, as for any change, and adds no entry (review round 3, M1)", async () => {
    await withRollback(db, async () => {
      const gone = "8".repeat(64);
      await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 8, 'text/plain', 'attachments/eight', $2)`, [gone, member]);
      const b = (await q<{ id: string }>(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3) returning id`, [gone, project, member]))[0].id;
      const d = await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: b, actor: holder });
      expect(await rpc("god_act_view", [d.act_id, holder])).toMatchObject({ state: "proposed", can_approve: true, stale_reason: null });
      // gone by a path no guard sees (replica mode skips the ordinary triggers), as a restore or an operator might leave it
      await q(`select set_config('session_replication_role', 'replica', true)`);
      await q(`delete from object_bindings where id = $1`, [b]);
      await q(`select set_config('session_replication_role', 'origin', true)`);
      // sm2-god-batch DB2-1 (0217): the page does not offer Approve on an act that approval would make stale; the act stays proposed
      expect(await rpc("god_act_view", [d.act_id, holder])).toMatchObject({ state: "proposed", can_approve: false, stale_reason: "statement_stale", can_cancel: true });
      const before = await head();
      expect(await approve(d.act_id, d.statement_sha256, holder)).toMatchObject({ status: "stale", state: "stale", reason: "statement_stale" });
      expect(await actRow(d.act_id)).toMatchObject({ state: "stale", applying_txid: null, approved_by: null });
      expect(await head()).toBe(before);
      // the statement screen no longer offers the approval, nor the cancel
      expect(await rpc("god_act_view", [d.act_id, holder])).toMatchObject({ state: "stale", can_approve: false, can_cancel: false });
    });
  });

  it("a delete's statement is checked again at approval: a dependent added or changed since makes the act stale (review round 3, M3)", async () => {
    // each case changes what depends on the subject, never the subject's own row (its fingerprint is checked to stay the same), so
    // only the statement built again tells. The stale answer comes before the delete's runner is asked for (T-GOD02-05)
    const staleAfter = async (kind: string, id: string, change: () => Promise<unknown>) => {
      await withRollback(db, async () => {
        const d = await propose({ op: "god_delete", codes: ["C-26"], kind, id, actor: holder });
        await change();
        expect(await digest(kind, id)).toBe(d.subject_sha256);
        const before = await head();
        expect(await approve(d.act_id, d.statement_sha256, holder)).toMatchObject({ status: "stale", state: "stale", reason: "statement_stale" });
        expect(await head()).toBe(before);
      });
    };
    const p = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Deleted', $1) returning id`, [U.stephen]))[0].id;
    const nine = "9".repeat(64);
    await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 9, 'text/plain', 'attachments/nine', $2)`, [nine, member]);
    const b9 = (await q<{ id: string }>(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3) returning id`, [nine, p, member]))[0].id;
    // a dependent added: another attachment of the project
    await staleAfter("projects", p, () => q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [objectSha, p, member]));
    // a dependent changed: the project's attachment tombstoned
    await staleAfter("projects", p, () => q(`update object_bindings set tombstoned_at = now() where id = $1`, [b9]));
    // the stored file: another attachment now names it, so the delete no longer removes it
    await staleAfter("object_bindings", b9, () => q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [nine, project, member]));
    // and nothing changed: the statement built again is the same, and the approval goes on to the operation, which a record's own
    // rule refuses here, the act naming only C-26 (T-GOD02-05)
    const d = await propose({ op: "god_delete", codes: ["C-26"], kind: "projects", id: p, actor: holder });
    await expect(approve(d.act_id, d.statement_sha256, holder)).rejects.toThrow(/^ERR_\w+: \[core:record_immutable\]/);
    expect((await actRow(d.act_id)).state).toBe("proposed");
  });

  it("any act's statement is checked again at approval: a project member renamed or removed since makes it stale (review round 4, M-1)", async () => {
    // the subject, a submission, keeps its fingerprint; only the people its statement names change (spec section 6)
    const staleAfter = async (change: () => Promise<unknown>) => {
      await withRollback(db, async () => {
        const extra = await f.person("Extra Person");
        await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, extra, U.stephen]);
        const r = await propose({ op: "gate2_accept", codes: ["C-12", SESSION], kind: "submissions", id: sub.id, actor: holder,
          args: { p_submission_sha256: sub.sha, p_generated_scope: { applies: false } } });
        expect(part(r.statement, 3)[1]).toContain("Extra Person");
        await q(`select set_config('test.extra', $1, true)`, [extra]);
        await change();
        expect(await digest("submissions", sub.id)).toBe(r.subject_sha256);
        const before = await head();
        expect(await approve(r.act_id, r.statement_sha256, holder)).toMatchObject({ status: "stale", state: "stale", reason: "statement_stale" });
        expect(await actRow(r.act_id)).toMatchObject({ state: "stale", applying_txid: null, approved_by: null });
        expect(await head()).toBe(before);
        expect(await f.count(`decisions where submission_id = $1`, [sub.id])).toBe(0);
      });
    };
    await staleAfter(() => q(`update users set display_name = 'Renamed Person' where id = current_setting('test.extra')::uuid`));
    await staleAfter(() => q(`update memberships set effective_to = now() where project_id = $1 and user_id = current_setting('test.extra')::uuid`, [project]));
  });
});

describe("refusals at proposal store nothing (REQ-GOD-04, REQ-GOD-05, REQ-GOD-11)", () => {
  const count = () => f.count(`god_acts`);
  it("a proposer without GOD is refused not_god_holder", async () => {
    const n = await count();
    await expect(propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: member, actor: member })).rejects.toThrow(/ERR_FORBIDDEN: \[god:not_god_holder\] Only a current GOD holder proposes a GOD act\./);
    expect(await count()).toBe(n);
  });
  it("an undeclared operation, rule code, argument or kind, a repeated code, or a subject digest not the record's now", async () => {
    const n = await count();
    await expect(propose({ op: "drop_everything", codes: ["C-26"], kind: "users", id: member, actor: holder })).rejects.toThrow(/the operation drop_everything is not one a GOD act runs/);
    await expect(propose({ op: "set_notice_setting", codes: ["C-99"], kind: "users", id: holder, actor: holder })).rejects.toThrow(/the rule code C-99 is not declared/);
    // a value shaped like an error is written after a fixed phrase, never in the error's place (review round 7, L4)
    const hostile = "ERR_FORBIDDEN: [module:not_owner]";
    const e1 = await propose({ op: "set_notice_setting", codes: [hostile], kind: "users", id: holder, actor: holder }).catch((e: Error) => e);
    expect((e1 as Error).message).toMatch(/^ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: the rule code ERR_FORBIDDEN: \[module:not_owner\] is not declared$/);
    const e2 = await propose({ op: hostile, codes: ["C-26"], kind: "users", id: holder, actor: holder }).catch((e: Error) => e);
    expect((e2 as Error).message).toMatch(/^ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: the operation ERR_FORBIDDEN: \[module:not_owner\] is not one a GOD act runs$/);
    await expect(propose({ op: "set_notice_setting", codes: [], kind: "users", id: holder, actor: holder })).rejects.toThrow(/at least one/);
    await expect(propose({ op: "set_notice_setting", codes: ["C-26", "C-26"], kind: "users", id: holder, actor: holder })).rejects.toThrow(/named once/);
    await expect(propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: holder, actor: holder, args: { p_actor: U.stephen } })).rejects.toThrow(/the argument p_actor is not one of set_notice_setting/);
    await expect(propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: holder, actor: holder, args: { p_nothing: 1 } })).rejects.toThrow(/the argument p_nothing is not one of/);
    await expect(propose({ op: "set_notice_setting", codes: ["C-26"], kind: "projects", id: project, actor: holder })).rejects.toThrow(/the operation set_notice_setting acts on a record of kind users/);
    await expect(propose({ op: "god_delete", codes: ["C-26"], kind: "god_record", id: member, sha: "0".repeat(64), actor: holder })).rejects.toThrow(/god_record is not one/);
    await expect(propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: holder, sha: "0".repeat(64), actor: holder })).rejects.toThrow(/ERR_STALE: \[god:subject_stale\] The subject fingerprint does not match/);
    await expect(propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: holder, actor: holder, token: "x".repeat(64), session: "s" })).rejects.toThrow(/a direction token goes with an act of an agent/);
    expect(await count()).toBe(n);
  });
  // the review of fc59262e5, H-2 (migration 0187): each such row is a subject, and its cause of god:not_owner is settable (REQ-GOD-11)
  it("a change or delete of a holding, the owner's record, or the row of S or of a holder is refused god:not_owner at proposal, and proposed by an act that names it (T-GOD03-03; DEC-427, DEC-430; REQ-GOD-04)", async () => {
    const said = (c: keyof typeof GOD_NOT_OWNER_CAUSES) => `ERR_FORBIDDEN: [god:not_owner] ${GOD_NOT_OWNER_CAUSES[c].sentence}`;
    await withRollback(db, async () => {
      const [{ id: gh }] = await q<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is null`, [holder]);
      const [{ id: oa }] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
      const refused = async (a: Parameters<typeof propose>[0], cause: keyof typeof GOD_NOT_OWNER_CAUSES) => {
        await db.exec("savepoint p"); await expect(propose(a), `${a.kind} ${cause}`).rejects.toThrow(said(cause)); await db.exec("rollback to savepoint p");
      };
      for (const [kind, id] of [["god_holders", gh], ["org_admins", oa]] as const) {
        await refused({ op: "god_delete", codes: ["core:record_immutable"], kind, id, actor: holder }, "holding-record");
        expect(await propose({ op: "god_delete", codes: ["core:record_immutable", "god:not_owner"], kind, id, actor: holder }), kind).toMatchObject({ status: "proposed", subject_kind: kind });
      }
      // S's row and a current holder's row, for a change of any field (its admission, its email and its id included, L7) and for a delete
      for (const id of [U.stephen, holder]) {
        await refused({ op: "god_change", codes: ["C-26"], kind: "users", id, actor: holder, args: { p_fields: { email: "else@example.test" } } }, "owner-row");
        expect(await propose({ op: "god_change", codes: ["C-26", "god:not_owner"], kind: "users", id, actor: holder, args: { p_fields: { admitted_at: null } } }), id).toMatchObject({ status: "proposed" });
        expect(await propose({ op: "god_change", codes: ["C-26", "god:not_owner"], kind: "users", id, actor: holder, args: { p_fields: { id: randomUUID(), email: "else@example.test" } } }), id).toMatchObject({ status: "proposed" });
      }
      // another person's admission (L7), and another person's id and email, which REQ-GOD-05 does not refuse
      await refused({ op: "god_change", codes: ["C-26"], kind: "users", id: member, actor: holder, args: { p_fields: { admitted_at: null } } }, "user-admission");
      expect(await propose({ op: "god_change", codes: ["C-26"], kind: "users", id: member, actor: holder, args: { p_fields: { id: randomUUID(), email: "else@example.test" } } })).toMatchObject({ status: "proposed" });
      expect(await propose({ op: "god_delete", codes: ["C-26", "team:not_owner", "team:removal_lowers_case"], kind: "users", id: member, actor: holder })).toMatchObject({ status: "proposed", operation: "god_delete", subject_id: member });
    });
  });
  it("a person an override act or a direction token names is refused act-party at proposal, not a raw foreign-key error (review of 7977ca3a9, L-1)", async () => {
    const said = (c: keyof typeof GOD_NOT_OWNER_CAUSES) => `ERR_FORBIDDEN: [god:not_owner] ${GOD_NOT_OWNER_CAUSES[c].sentence}`;
    const refused = async (id: string, cause: keyof typeof GOD_NOT_OWNER_CAUSES) => {
      await db.exec("savepoint p");
      await expect(propose({ op: "god_delete", codes: ["C-26"], kind: "users", id, actor: holder }), id).rejects.toThrow(said(cause));
      await db.exec("rollback to savepoint p");
    };
    await withRollback(db, async () => {
      // each of the five columns that name a person: the act's holder, directing person and approver; the token's person and revoker
      const [actHolder, directing, approvedBy, tokenPerson, revoker, admitter] = [await f.person("Act Holder"), await f.person("Directing Person"),
        await f.person("Approving Person"), await f.person("Token Person"), await f.person("Revoking Person"), await f.person("Admitting Person")];
      const agent = (await q<{ r: { identity_id: string } }>(`select register_service_identity($1, $2, false, now() + interval '30 days', $3, $2, $4) as r`,
        [`agent-${randomUUID().slice(0, 8)}`, U.stephen, (randomUUID() + randomUUID()).replace(/-/g, ""), rid()]))[0].r.identity_id;
      const token = (await q<{ id: string }>(`insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id)
        values ($1, $2, $3, 's-1', now() + interval '1 day', $4) returning id`, [sha(randomUUID()), agent, tokenPerson, rid()]))[0].id;
      await q(`insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id, revoked_at, revoked_by)
        values ($1, $2, $3, 's-2', now() + interval '1 day', $4, now(), $5)`, [sha(randomUUID()), agent, U.stephen, rid(), revoker]);
      await q(`select set_config('cyberos.core_write', 'restore', true)`);
      await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state,
                 applying_txid, approved_by, request_id, direction_token, session_id, directing_user_id)
               values ($1, $2, 'owner:fixture', 'gate2_accept', '{C-12}', 'submissions', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'applying',
                 txid_current(), $5, $6, $7, 's-1', $8)`, [randomUUID(), actHolder, sub.id, "0".repeat(64), approvedBy, rid(), token, directing]);
      await q(`update users set admitted_by = $1 where id = $2`, [admitter, actHolder]);
      await q(`select set_config('cyberos.core_write', '', true)`);
      const n = await count();
      for (const id of [actHolder, directing, approvedBy, tokenPerson, revoker]) await refused(id, "act-party");
      // a person whose dependents include a person an act names: the walk refuses the dependent
      await refused(admitter, "dependent");
      expect(await count()).toBe(n);
    });
  });

  it("a holding that ended before the proposal reached its row is refused not_god_holder, nothing stored (L1)", async () => {
    // the check runs again under the GOD record's lock; with one connection here, the end is made to fall between the first check
    // and the second by a holding read that answers null in this transaction only
    await withRollback(db, async () => {
      await db.exec(`alter function god_holding_ref(uuid) rename to god_holding_ref_declared;
        create function god_holding_ref(p_user uuid) returns text language sql stable as $f$ select null::text $f$;`);
      const n = await count();
      await db.exec("savepoint h");
      await expect(propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: holder, actor: holder })).rejects.toThrow(/ERR_FORBIDDEN: \[god:not_god_holder\]/);
      await db.exec("rollback to savepoint h");
      expect(await count()).toBe(n);
    });
  });
  it("a code no act sets aside is refused naming that code (U-60 A, D-066); god:not_owner is a code an act names (revision v0.29)", async () => {
    await withRollback(db, async () => {
      expect(await propose({ op: "set_notice_setting", codes: ["C-26", "god:not_owner"], kind: "users", id: holder, actor: holder })).toMatchObject({ status: "proposed" });
    });
    await expect(propose({ op: "set_notice_setting", codes: ["god:statement_not_approved"], kind: "users", id: holder, actor: holder })).rejects.toThrow(/\[god:statement_not_approved\]/);
    await expect(propose({ op: "set_notice_setting", codes: ["god:god_record_append_only"], kind: "users", id: holder, actor: holder })).rejects.toThrow(/\[god:god_record_append_only\]/);
  });
  it("every other code of the never list is refused as one no act sets aside, not as undeclared (revision v0.26.7; review round 5, L1)", async () => {
    const n = await count();
    const named = ["god:statement_not_approved", "god:god_record_append_only"];
    // with the status-form codes, agent:request_stale among them (REQ-INB-03; T-AGT01-02)
    expect(Object.keys(GOD_STATUS_NEVER_CODES)).toContain("agent:request_stale");
    for (const code of [...GOD_NEVER_SET_ASIDE.filter((c) => !named.includes(c)), ...Object.keys(GOD_STATUS_NEVER_CODES)]) {
      const e = await propose({ op: "set_notice_setting", codes: [code], kind: "users", id: holder, actor: holder }).catch((x: Error) => x);
      expect((e as Error).message).toBe(`ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule code ${code} is never set aside by a GOD act`);
    }
    expect(await count()).toBe(n);
  });
});

describe("the GOD role's own rows as subjects of god_change and god_delete (T-GOD03-03; AC-GOD-02 subjects part; DEC-427, DEC-430, DEC-507)", () => {
  const applied = async (a: { act_id: string; statement_sha256: string }) => approve(a.act_id, a.statement_sha256, holder);
  /** A refusal at approval inside a rolled-back transaction: a savepoint keeps the transaction usable. */
  const refusedAt = async (a: { act_id: string; statement_sha256: string }, answer: string | RegExp) => {
    await db.exec("savepoint r"); await expect(applied(a)).rejects.toThrow(answer); await db.exec("rollback to savepoint r");
  };
  const IMMUTABLE = /^ERR_UNPROCESSABLE: \[core:record_immutable\] /;
  /** An agent with a direction token for a person; the token's id. */
  const token = async () => {
    const agent = (await q<{ r: { identity_id: string } }>(`select register_service_identity($1, $2, false, now() + interval '30 days', $3, $2, $4) as r`,
      [`agent-${randomUUID().slice(0, 8)}`, U.stephen, (randomUUID() + randomUUID()).replace(/-/g, ""), rid()]))[0].r.identity_id;
    return (await q<{ id: string }>(`insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id)
      values ($1, $2, $3, 's-t', now() + interval '1 day', $4) returning id`, [sha(randomUUID()), agent, member, rid()]))[0].id;
  };
  /** A fixture act applying in this transaction, as the restore writer writes one; cyberos.god_act names it. */
  const applyingFixture = async (codes: string[], kind: string, id: string | null, operation = "god_change") => {
    const act = randomUUID();
    await q(`select set_config('cyberos.core_write', 'restore', true)`);
    await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
               state, applying_txid, approved_by, request_id)
             values ($1, $2, 'owner:fixture', $3, $4, $5, $6, $7, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $8)`,
      [act, U.stephen, operation, codes, kind, id ?? act, "0".repeat(64), rid()]);
    await q(`select set_config('cyberos.core_write', '', true)`);
    await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
    return act;
  };

  it("the holdings, the owner's record and S's users row are changed and deleted by an act that names the row's own code", async () => {
    await withRollback(db, async () => {
      const other = await f.person("Second Holder");
      await rpc("grant_god", [other, U.stephen, rid()]);
      const [{ id: gh }] = await q<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is null`, [other]);
      // without the row's code the row's own refusal answers; with it the act applies
      await refusedAt(await propose({ op: "god_delete", codes: ["god:not_owner"], kind: "god_holders", id: gh, actor: holder }), IMMUTABLE);
      expect(await applied(await propose({ op: "god_delete", codes: ["core:record_immutable", "god:not_owner"], kind: "god_holders", id: gh, actor: holder })))
        .toMatchObject({ status: "applied", result: { status: "deleted", kind: "god_holders", id: gh } });
      expect(await q(`select 1 from god_holders where id = $1`, [gh])).toEqual([]);
      const [{ id: oa }] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
      const at = "2020-01-02T03:04:05+00:00";
      expect(await applied(await propose({ op: "god_change", codes: ["core:range_ended_once", "god:not_owner"], kind: "org_admins", id: oa, actor: holder,
        args: { p_fields: { effective_from: at } } }))).toMatchObject({ status: "applied", result: { status: "changed" } });
      expect((await q<{ t: string }>(`select effective_from = $2::timestamptz as t from org_admins where id = $1`, [oa, at]))[0].t).toBe(true);
      // S's users row: another field, and the admission (L7)
      expect(await applied(await propose({ op: "god_change", codes: ["god:not_owner"], kind: "users", id: U.stephen, actor: holder,
        args: { p_fields: { display_name: "Renamed S" } } }))).toMatchObject({ status: "applied" });
      expect((await q<{ d: string }>(`select display_name as d from users where id = $1`, [U.stephen]))[0].d).toBe("Renamed S");
    });
  });
  // the review of fc59262e5, H-2 (migration 0187): god_change checks the cause when it applies, as god_delete does
  it("god_change asks god_set_aside for god:not_owner when it applies: an applying act that does not name it changes no row of a holding or of S", async () => {
    await withRollback(db, async () => {
      const [{ id: oa }] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
      await applyingFixture(["core:range_ended_once"], "org_admins", oa);
      await db.exec("savepoint c");
      await expect(q(`select god_change('org_admins', $1, $2, $3, $4)`, [oa, JSON.stringify({ created_by: holder }), holder, rid()]))
        .rejects.toThrow(`ERR_FORBIDDEN: [god:not_owner] ${GOD_NOT_OWNER_CAUSES["holding-record"].sentence}`);
      await db.exec("rollback to savepoint c");
      await applyingFixture(["C-26"], "users", U.stephen);
      await db.exec("savepoint c");
      await expect(q(`select god_change('users', $1, $2, $3, $4)`, [U.stephen, JSON.stringify({ display_name: "x" }), holder, rid()]))
        .rejects.toThrow(`ERR_FORBIDDEN: [god:not_owner] ${GOD_NOT_OWNER_CAUSES["owner-row"].sentence}`);
      await db.exec("rollback to savepoint c");
      await applyingFixture(["C-26", "god:not_owner"], "users", U.stephen);
      expect((await q<{ r: { status: string } }>(`select god_change('users', $1, $2, $3, $4) as r`, [U.stephen, JSON.stringify({ display_name: "Named" }), holder, rid()]))[0].r)
        .toMatchObject({ status: "changed" });
    });
  });
  // the review of fc59262e5, M-1 (migration 0187): a GOD change that ends or starts a holding is a revocation or a grant, each one entry
  it("a GOD change that ends a holding writes its revocation entry, and one that starts it again writes its grant entry; the approver is the act's", async () => {
    await withRollback(db, async () => {
      const other = await f.person("Changed Holder");
      await rpc("grant_god", [other, U.stephen, rid()]);
      const [{ id: gh }] = await q<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is null`, [other]);
      const entries = async () => q(`select entry_kind, operation, holder_id, granter_id, approver_id from god_record where subject_kind = 'god_holders' and subject_id = $1 and operation = 'god_change' and entry_kind in ('grant', 'revocation') order by seq`, [gh]);
      expect(await applied(await propose({ op: "god_change", codes: ["god:not_owner"], kind: "god_holders", id: gh, actor: holder,
        args: { p_fields: { effective_to: "2020-01-02T03:04:05+00:00" } } }))).toMatchObject({ status: "applied" });
      expect(await rpc("is_current_god", [other])).toBe(false);
      expect(await entries()).toEqual([{ entry_kind: "revocation", operation: "god_change", holder_id: other, granter_id: U.stephen, approver_id: holder }]);
      expect(await applied(await propose({ op: "god_change", codes: ["god:not_owner", "core:range_ended_once"], kind: "god_holders", id: gh, actor: holder,
        args: { p_fields: { effective_to: null } } }))).toMatchObject({ status: "applied" });
      expect(await rpc("is_current_god", [other])).toBe(true);
      expect((await entries()).map((e) => (e as { entry_kind: string }).entry_kind)).toEqual(["revocation", "grant"]);
    });
  });
  // the review of ea4d103c1, M-2 (migration 0192): a GOD delete of a live holding, also as a dependent of the holder's users row,
  // is a revocation; a GOD change or delete of S's org_admins row that ends, starts or moves S's holding as S is a revocation or a
  // grant. Each is one entry, the approver the act's (REQ-GOD-01, AC-GOD-01)
  const holdingEntries = async (kind: string, id: string) => q(`select entry_kind, operation, holder_id, granter_id, approver_id from god_record
    where subject_kind = $1 and subject_id = $2 and operation in ('god_change', 'god_delete') and entry_kind in ('grant', 'revocation') order by seq`, [kind, id]);
  it("a GOD delete of a live holding writes its revocation entry; a delete of an ended holding writes none", async () => {
    await withRollback(db, async () => {
      const other = await f.person("Deleted Holding");
      await rpc("grant_god", [other, U.stephen, rid()]);
      const [{ id: gh }] = await q<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is null`, [other]);
      expect(await applied(await propose({ op: "god_delete", codes: ["core:record_immutable", "god:not_owner"], kind: "god_holders", id: gh, actor: holder })))
        .toMatchObject({ status: "applied", result: { status: "deleted" } });
      expect(await rpc("is_current_god", [other])).toBe(false);
      expect(await holdingEntries("god_holders", gh)).toEqual([{ entry_kind: "revocation", operation: "god_delete", holder_id: other, granter_id: U.stephen, approver_id: holder }]);
      await rpc("grant_god", [other, U.stephen, rid()]);
      await rpc("revoke_god", [other, U.stephen, rid()]);
      const [{ id: ended }] = await q<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is not null`, [other]);
      expect(await applied(await propose({ op: "god_delete", codes: ["core:record_immutable", "god:not_owner"], kind: "god_holders", id: ended, actor: holder })))
        .toMatchObject({ status: "applied" });
      expect(await holdingEntries("god_holders", ended)).toEqual([]);
    });
  });
  it("a GOD delete of a holder's users row writes the revocation entry of the holding that goes with it", async () => {
    await withRollback(db, async () => {
      const other = await f.person("Deleted Holder");
      await rpc("grant_god", [other, U.stephen, rid()]);
      const [{ id: gh }] = await q<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is null`, [other]);
      expect(await applied(await propose({ op: "god_delete", codes: ["C-26", "core:record_immutable", "god:not_owner"], kind: "users", id: other, actor: holder })))
        .toMatchObject({ status: "applied", result: { status: "deleted" } });
      expect(await q(`select 1 from god_holders where id = $1`, [gh])).toEqual([]);
      expect(await holdingEntries("god_holders", gh)).toEqual([{ entry_kind: "revocation", operation: "god_delete", holder_id: other, granter_id: U.stephen, approver_id: holder }]);
    });
  });
  it("a GOD change of S's org_admins row that moves it, ends it, or revokes and gives back S's holding as S writes each revocation and grant entry", async () => {
    await withRollback(db, async () => {
      const [{ id: row }] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
      const change = async (fields: Record<string, unknown>) =>
        expect(await applied(await propose({ op: "god_change", codes: ["core:range_ended_once", "god:not_owner"], kind: "org_admins", id: row, actor: holder,
          args: { p_fields: fields } }))).toMatchObject({ status: "applied" });
      const kinds = async () => (await holdingEntries("org_admins", row)).map((e) => [(e as { entry_kind: string }).entry_kind, (e as { holder_id: string }).holder_id]);
      await change({ god_revoked_at: "2020-01-02T03:04:05+00:00" });
      expect(await holdingEntries("org_admins", row)).toEqual([{ entry_kind: "revocation", operation: "god_change", holder_id: U.stephen, granter_id: null, approver_id: holder }]);
      await change({ god_revoked_at: null });
      expect(await kinds()).toEqual([["revocation", U.stephen], ["grant", U.stephen]]);
      await change({ user_id: member });
      expect(await kinds()).toEqual([["revocation", U.stephen], ["grant", U.stephen], ["revocation", U.stephen], ["grant", member]]);
      await change({ effective_to: "2020-01-02T03:04:05+00:00" });
      expect(await kinds()).toEqual([["revocation", U.stephen], ["grant", U.stephen], ["revocation", U.stephen], ["grant", member], ["revocation", member]]);
      // a change that leaves the holding as it is writes no entry
      const n = (await kinds()).length;
      await change({ created_by: holder });
      expect(await kinds()).toHaveLength(n);
    });
  });
  it("a GOD delete of S's current org_admins row writes the revocation entry of S's holding as S", async () => {
    await withRollback(db, async () => {
      const [{ id: row }] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
      expect(await applied(await propose({ op: "god_delete", codes: ["core:record_immutable", "god:not_owner"], kind: "org_admins", id: row, actor: holder })))
        .toMatchObject({ status: "applied", result: { status: "deleted" } });
      expect(await holdingEntries("org_admins", row)).toEqual([{ entry_kind: "revocation", operation: "god_delete", holder_id: U.stephen, granter_id: null, approver_id: holder }]);
    });
  });
  // the review of 2cb808ceb, L-6 (migration 0195): one row-level rule says when S holds GOD as S. god_owner_holds and
  // org_admins_god_entries call it, and neither keeps its own copy of the rule (DEC-248). The review of d3dad9ea0, L-4 (migration
  // 0197): move_org_admin and revoke_god call it too.
  it("god_owner_row_holds is the one rule of S's holding as S on an org_admins row; each function that reads that holding calls it", async () => {
    const t = "2020-01-02T03:04:05+00:00";
    expect(await q(`select god_owner_row_holds(a, b) as h from (values (null::timestamptz, null::timestamptz), ($1::timestamptz, null), (null, $1::timestamptz), ($1::timestamptz, $1::timestamptz)) v(a, b)`, [t]))
      .toEqual([{ h: true }, { h: false }, { h: false }, { h: false }]);
    for (const fn of ["god_owner_holds(uuid)", "org_admins_god_entries()", "move_org_admin(uuid, text, uuid, uuid)", "revoke_god(uuid, uuid, uuid, text)"]) {
      const def = (await q<{ d: string }>(`select pg_get_functiondef($1::regprocedure) as d`, [fn]))[0].d;
      expect(def, fn).toContain("god_owner_row_holds(");
      expect(def, fn).not.toMatch(/\bgod_revoked_at is (?:not )?null/);
    }
    expect(await q(`select has_function_privilege(r, 'god_owner_row_holds(timestamptz, timestamptz)', 'execute') as x from unnest(array['anon', 'authenticated', 'service_role']) r`))
      .toEqual([{ x: false }, { x: false }, { x: false }]);
  });
  // the review of d3dad9ea0, M-1 (migration 0197): the three triggers of the holdings name no operation in their text. They read
  // the operation of the applying act. Two facts make that equal to the earlier checks of the operation's name. This test pins them.
  it("no declared operation names a holding as its subject, only a GOD delete deletes a holding, and the holding triggers name no operation", async () => {
    // fact 1: no declared operation names god_holders or org_admins as its subject kind. Only god_change, god_delete and god_read
    // take any kind as the subject, and god_read is stable, so it writes nothing.
    expect(await q(`select name, change from god_operations() where subject_kind is null or subject_kind in ('god_holders', 'org_admins') order by name`))
      .toEqual([{ name: "god_change", change: "change" }, { name: "god_delete", change: "delete" }, { name: "god_read", change: "none" }]);
    expect(await q(`select provolatile as v from pg_proc where oid = 'god_read(text, text, uuid)'::regprocedure`)).toEqual([{ v: "s" }]);
    // fact 2: no function body deletes from god_holders or org_admins by name, and only god_delete and its god_delete_row delete
    // from a table that a format names
    const bodies = await q<{ name: string; body: string }>(`select p.proname as name, lower(p.prosrc) as body from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace where n.nspname not in ('pg_catalog', 'information_schema')`);
    expect(bodies.length).toBeGreaterThan(100);
    expect(bodies.filter((b) => /\bdelete\s+from\s+(?:only\s+)?(?:"?public"?\s*\.\s*)?"?(?:god_holders|org_admins)\b/.test(b.body)).map((b) => b.name)).toEqual([]);
    expect([...new Set(bodies.filter((b) => /\bdelete\s+from\s+(?:only\s+)?(?:"?public"?\s*\.\s*)?%/.test(b.body)).map((b) => b.name))].sort())
      .toEqual(["god_delete", "god_delete_row"]);
    for (const fn of ["god_holders_service_statement()", "org_admins_god_entries()"]) {
      const def = (await q<{ d: string }>(`select pg_get_functiondef($1::regprocedure) as d`, [fn]))[0].d;
      expect(def, fn).not.toMatch(/'god_(?:change|delete)'/);
    }
  });
  // the review of fc59262e5, M-2 (migration 0187): the granter of an identity's holding approved its standing statement
  it("a GOD change of the granter of an agent's holding is refused god:standing_statement_missing, also by an act that names god:not_owner", async () => {
    await withRollback(db, async () => {
      const agent = (await q<{ r: { identity_id: string } }>(`select register_service_identity($1, $2, false, now() + interval '30 days', $3, $2, $4) as r`,
        [`agent-${randomUUID().slice(0, 8)}`, U.stephen, (randomUUID() + randomUUID()).replace(/-/g, ""), rid()]))[0].r.identity_id;
      await rpc("grant_god", [agent, "Standing statement: this agent may act for the organization owner when the owner directs it.", U.stephen, rid(), "session"]);
      const [{ id: gh }] = await q<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is null`, [agent]);
      await refusedAt(await propose({ op: "god_change", codes: ["god:not_owner", "core:range_ended_once"], kind: "god_holders", id: gh, actor: holder, args: { p_fields: { granted_by: holder } } }),
        /^ERR_UNPROCESSABLE: \[god:standing_statement_missing\] .* Detail: the granter of an identity's holding/);
      expect(await q(`select granted_by from god_holders where id = $1`, [gh])).toEqual([{ granted_by: U.stephen }]);
    });
  });
  // the review of fc59262e5, M-5 (migration 0187): a broken unique key or not-null rule is a fact, as a broken foreign key is (REQ-GOD-05)
  it("a GOD change that breaks a unique key or a not-null rule fails with core:invariant, and nothing changes", async () => {
    await withRollback(db, async () => {
      const [{ email }] = await q<{ email: string }>(`select email from users where id = $1`, [holder]);
      await refusedAt(await propose({ op: "god_change", codes: ["C-26"], kind: "users", id: member, actor: holder, args: { p_fields: { email } } }),
        /^ERR_CONFLICT: \[core:invariant\] This would break an internal invariant of the records, which no act changes: the unique key \S+ of .+ does not hold after this change; nothing changed$/);
      await refusedAt(await propose({ op: "god_change", codes: ["C-26"], kind: "users", id: member, actor: holder, args: { p_fields: { created_at: null } } }),
        /^ERR_CONFLICT: \[core:invariant\] This would break an internal invariant of the records, which no act changes: the not-null rule of \S+ of .+ does not hold after this change; nothing changed$/);
    });
  });
  it("a GOD change that breaks a foreign key fails with core:invariant, which names the key, and nothing changes", async () => {
    await withRollback(db, async () => {
      const identity = (await rpc("register_service_identity", ["Agent of the key", U.stephen, false, "agent", new Date(Date.now() + 3_600_000).toISOString(), "e".repeat(64), U.stephen, rid(), "session"])).identity_id as string;
      await refusedAt(await propose({ op: "god_change", codes: ["C-26", "god:not_owner"], kind: "service_identities", id: identity, actor: holder, args: { p_fields: { answerable_user_id: randomUUID() } } }),
        /^ERR_CONFLICT: \[core:invariant\] This would break an internal invariant of the records, which no act changes: the foreign key \S+ of .+ does not hold after this change; nothing changed$/);
      expect(await q(`select answerable_user_id from service_identities where user_id = $1`, [identity])).toEqual([{ answerable_user_id: U.stephen }]);
    });
  });
  it("a change of a person's id is refused with core:invariant, and nothing changes", async () => {
    await withRollback(db, async () => {
      const a = await propose({ op: "god_change", codes: ["C-26"], kind: "users", id: member, actor: holder, args: { p_fields: { id: randomUUID() } } });
      await refusedAt(a, /^ERR_CONFLICT: \[core:invariant\] This would break an internal invariant of the records, which no act changes: an account keeps its id, because a sign-in names it$/);   // users_id_fixed (0278)
      expect(await q(`select 1 from users where id = $1`, [member])).toHaveLength(1);
      expect((await actRow(a.act_id)).state).toBe("proposed");
    });
  });
  it("another act's row is changed and deleted by an act that names core:record_immutable on it; without it the refusal is core:record_immutable (DEC-430)", async () => {
    await withRollback(db, async () => {
      const other = await propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: holder, actor: holder });
      const changed = randomUUID();
      await refusedAt(await propose({ op: "god_change", codes: ["C-26"], kind: "god_acts", id: other.act_id, actor: holder, args: { p_fields: { request_id: changed } } }), IMMUTABLE);
      expect(await applied(await propose({ op: "god_change", codes: ["core:record_immutable"], kind: "god_acts", id: other.act_id, actor: holder,
        args: { p_fields: { request_id: changed } } }))).toMatchObject({ status: "applied", result: { status: "changed", kind: "god_acts" } });
      expect((await q<{ r: string }>(`select request_id as r from god_acts where id = $1`, [other.act_id]))[0].r).toBe(changed);
      expect(await applied(await propose({ op: "god_delete", codes: ["core:record_immutable"], kind: "god_acts", id: other.act_id, actor: holder })))
        .toMatchObject({ status: "applied", result: { status: "deleted", kind: "god_acts" } });
      expect(await q(`select 1 from god_acts where id = $1`, [other.act_id])).toEqual([]);
    });
  });
  it("the act being applied never changes or deletes its own row, also when it names core:record_immutable on it (core:invariant)", async () => {
    for (const op of ["god_change", "god_delete"]) {
      await withRollback(db, async () => {
        const act = await applyingFixture(["core:record_immutable"], "god_acts", null, op);
        const write = op === "god_change" ? q(`update god_acts set holder_ref = 'x' where id = $1`, [act]) : q(`delete from god_acts where id = $1`, [act]);
        await expect(write).rejects.toThrow(/^ERR_UNPROCESSABLE: \[core:invariant\] This would break an internal invariant of the records, which no act changes: the GOD act being applied does not change or delete its own row$/);
      });
    }
  });
  it("a direction token is a subject: deleted by an act that names core:record_immutable, but not while an act names it, which fails on the foreign key (DEC-430)", async () => {
    await withRollback(db, async () => {
      const t = await token();
      expect(await applied(await propose({ op: "god_delete", codes: ["core:record_immutable"], kind: "god_direction_tokens", id: t, actor: holder })))
        .toMatchObject({ status: "applied", result: { status: "deleted", kind: "god_direction_tokens" } });
      expect(await q(`select 1 from god_direction_tokens where id = $1`, [t])).toEqual([]);
    });
    await withRollback(db, async () => {
      const t = await token();
      await q(`select set_config('cyberos.core_write', 'restore', true)`);
      await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state,
                 decided_at, request_id, direction_token, session_id, directing_user_id)
               values ($1, $2, 'owner:fixture', 'gate2_accept', '{C-12}', 'submissions', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'cancelled',
                 now(), $5, $6, 's-t', $7)`, [randomUUID(), holder, sub.id, "0".repeat(64), rid(), t, member]);
      await q(`select set_config('cyberos.core_write', '', true)`);
      const a = await propose({ op: "god_delete", codes: ["core:record_immutable"], kind: "god_direction_tokens", id: t, actor: holder });
      await refusedAt(a, /^ERR_CONFLICT: \[core:invariant\] This would break an internal invariant of the records, which no act changes: the foreign key god_acts_direction_token_fkey of GOD acts does not hold after this delete; nothing changed$/);
      expect(await q(`select 1 from god_direction_tokens where id = $1`, [t])).toHaveLength(1);
    });
  });
  it("a change of a token's created_at is refused god:token_created_fixed, also by an act that names the token's own code", async () => {
    await withRollback(db, async () => {
      const t = await token();
      const a = await propose({ op: "god_change", codes: ["core:range_ended_once"], kind: "god_direction_tokens", id: t, actor: holder,
        args: { p_fields: { created_at: "2020-01-01T00:00:00+00:00" } } });
      await refusedAt(a, `ERR_FORBIDDEN: [god:token_created_fixed] ${GOD_CODES.token_created_fixed.sentence}`);
      // an earlier expiry of the token is changed with the token's own code
      expect(await applied(await propose({ op: "god_change", codes: ["core:range_ended_once"], kind: "god_direction_tokens", id: t, actor: holder,
        args: { p_fields: { expires_at: new Date(Date.now() + 3_600_000).toISOString() } } }))).toMatchObject({ status: "applied" });
    });
  });
  // the review of 0178 (security, H-1, M-1, M-2): the act's own mechanism stays on the never list in each row that is a subject
  /** Each update is refused with its code inside the act; a savepoint keeps the transaction usable. */
  const refusedEach = async (cases: [string, unknown[], string][]) => {
    for (const [sql, params, code] of cases) {
      await db.exec("savepoint e");
      await expect(q(sql, params), sql).rejects.toThrow(new RegExp(`^ERR_[A-Z_]+: \\[${code}\\] `));
      await db.exec("rollback to savepoint e");
    }
  };
  it("a GOD change of a service holding keeps its standing statement: a removed or changed statement is refused god:standing_statement_missing (H-1)", async () => {
    await withRollback(db, async () => {
      const agent = (await q<{ r: { identity_id: string } }>(`select register_service_identity($1, $2, false, now() + interval '30 days', $3, $2, $4) as r`,
        [`agent-${randomUUID().slice(0, 8)}`, U.stephen, (randomUUID() + randomUUID()).replace(/-/g, ""), rid()]))[0].r.identity_id;
      const [{ id: gh }] = await q<{ id: string }>(`insert into god_holders (user_id, granted_by, standing_statement, standing_statement_sha256)
        values ($1, $2, 'The standing statement.', encode(sha256(convert_to('The standing statement.', 'UTF8')), 'hex')) returning id`, [agent, U.stephen]);
      // a moved start is a grant under a GOD change, so the act names god:not_owner too (0187, the review of fc59262e5, M-1)
      await applyingFixture(["core:range_ended_once", "core:record_immutable", "god:not_owner"], "god_holders", gh);
      await refusedEach([
        [`update god_holders set standing_statement = null, standing_statement_sha256 = null where id = $1`, [gh], "god:standing_statement_missing"],
        [`update god_holders set standing_statement = 'Another.', standing_statement_sha256 = encode(sha256(convert_to('Another.', 'UTF8')), 'hex') where id = $1`, [gh], "god:standing_statement_missing"],
      ]);
      // another column of the holding changes with the row's own code
      expect(await q(`update god_holders set effective_from = effective_from - interval '1 second' where id = $1 returning id`, [gh])).toHaveLength(1);
    });
  });
  it("a GOD change of another act's row changes no column of the act's mechanism: each is refused with the never-list code that fits (M-1)", async () => {
    await withRollback(db, async () => {
      const other = await propose({ op: "set_notice_setting", codes: ["C-26"], kind: "users", id: holder, actor: holder });
      await applyingFixture(["core:record_immutable"], "god_acts", other.act_id);
      const id = other.act_id;
      await refusedEach([
        [`update god_acts set state = 'cancelled', decided_at = now() where id = $1`, [id], "god:act_not_proposed"],
        [`update god_acts set applying_txid = txid_current() where id = $1`, [id], "god:act_not_proposed"],
        [`update god_acts set approved_by = $2 where id = $1`, [id, U.stephen], "god:statement_not_approved"],
        [`update god_acts set statement = 'x', statement_sha256 = encode(sha256('x'::bytea), 'hex') where id = $1`, [id], "god:statement_not_approved"],
        [`update god_acts set rule_codes = '{C-27}' where id = $1`, [id], "god:statement_not_approved"],
        [`update god_acts set subject_id = $2 where id = $1`, [id, member], "god:statement_not_approved"],
        [`update god_acts set args = '{"p_x": 1}' where id = $1`, [id], "god:statement_not_approved"],
        [`update god_acts set holder = $2 where id = $1`, [id, U.stephen], "god:not_god_holder"],
        [`update god_acts set holder_ref = 'x' where id = $1`, [id], "god:not_god_holder"],
        [`update god_acts set used_at = now(), used_txid = txid_current() where id = $1`, [id], "god:act_not_usable"],
        [`update god_acts set session_id = 's' where id = $1`, [id], "god:direction_missing"],
      ]);
      // the one column outside the mechanism changes
      expect(await q(`update god_acts set request_id = gen_random_uuid() where id = $1 returning id`, [id])).toHaveLength(1);
    });
  });
  it("a GOD change of a direction token changes neither whom and what it names nor its revocation once made (M-2)", async () => {
    await withRollback(db, async () => {
      const t = await token();
      await applyingFixture(["core:range_ended_once", "core:record_immutable"], "god_direction_tokens", t);
      await refusedEach([
        [`update god_direction_tokens set person = $2 where id = $1`, [t, U.stephen], "god:direction_missing"],
        [`update god_direction_tokens set token_sha256 = $2 where id = $1`, [t, sha(randomUUID())], "god:direction_missing"],
        [`update god_direction_tokens set session_id = 's-other' where id = $1`, [t], "god:direction_missing"],
      ]);
      // the revocation is made, and is then not unmade
      expect(await q(`update god_direction_tokens set revoked_at = now(), revoked_by = $2 where id = $1 returning id`, [t, U.stephen])).toHaveLength(1);
      await refusedEach([[`update god_direction_tokens set revoked_at = null, revoked_by = null where id = $1`, [t], "god:direction_missing"]]);
    });
  });
  // the review of 0179 (security): a move of a holding is a grant, and a token's expiry is only made earlier while the token is live
  it("a GOD change that moves or re-attributes a holding is a grant: god:not_owner unless the act names it, and never to a person not admitted", async () => {
    await withRollback(db, async () => {
      const other = await f.person("Moved Holder");
      await rpc("grant_god", [other, U.stephen, rid()]);
      const [{ id: gh }] = await q<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is null`, [other]);
      await applyingFixture(["core:range_ended_once", "core:record_immutable"], "god_holders", gh);
      await refusedEach([
        [`update god_holders set user_id = $2 where id = $1`, [gh, member], "god:not_owner"],
        [`update god_holders set granted_by = $2 where id = $1`, [gh, holder], "god:not_owner"],
      ]);
    });
    await withRollback(db, async () => {
      const other = await f.person("Moved Holder");
      await rpc("grant_god", [other, U.stephen, rid()]);
      const [{ id: gh }] = await q<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is null`, [other]);
      const waiting = randomUUID();
      await q(`insert into users (id, email) values ($1, $2)`, [waiting, `waiting-${waiting.slice(0, 8)}@example.test`]);
      // the act names god:not_owner on the holding: the move is made, but never to a person who is not admitted
      await applyingFixture(["core:range_ended_once", "god:not_owner"], "god_holders", gh);
      await refusedEach([[`update god_holders set user_id = $2 where id = $1`, [gh, waiting], "god:holder_not_admitted"]]);
      expect(await q(`update god_holders set user_id = $2, granted_by = $3 where id = $1 returning id`, [gh, member, holder])).toHaveLength(1);
    });
  });
  it("a person who holds GOD without a standing statement does not become an agent, also by an act that names god:not_owner (god:standing_statement_missing)", async () => {
    await withRollback(db, async () => {
      const p = randomUUID();
      await q(`insert into users (id, email) values ($1, $2)`, [p, `kind-${p.slice(0, 8)}@example.test`]);
      await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [p, U.stephen]);
      await applyingFixture(["god:not_owner"], "users", p);
      await refusedEach([[`update users set kind = 'service' where id = $1`, [p], "god:standing_statement_missing"]]);
    });
  });
  it("a GOD change of a token's expiry only makes a live token end earlier: an extension, and any change of an expired or revoked token, is refused god:direction_missing", async () => {
    await withRollback(db, async () => {
      const t = await token();
      const expired = (await q<{ id: string }>(`insert into god_direction_tokens (token_sha256, identity, person, session_id, created_at, expires_at, request_id)
        select $1, identity, person, 's-old', now() - interval '2 days', now() - interval '1 day', $2 from god_direction_tokens where id = $3 returning id`,
        [sha(randomUUID()), rid(), t]))[0].id;
      await applyingFixture(["core:range_ended_once", "core:record_immutable"], "god_direction_tokens", t);
      await refusedEach([
        [`update god_direction_tokens set expires_at = expires_at + interval '1 hour' where id = $1`, [t], "god:direction_missing"],
        [`update god_direction_tokens set expires_at = expires_at - interval '1 hour' where id = $1`, [expired], "god:direction_missing"],
      ]);
      expect(await q(`update god_direction_tokens set expires_at = expires_at - interval '1 hour' where id = $1 returning id`, [t])).toHaveLength(1);
      expect(await q(`update god_direction_tokens set revoked_at = now(), revoked_by = $2 where id = $1 returning id`, [t, U.stephen])).toHaveLength(1);
      await refusedEach([[`update god_direction_tokens set expires_at = expires_at - interval '1 minute' where id = $1`, [t], "god:direction_missing"]]);
    });
  });
  it("inside a GOD act the pending owner recovery's columns, and the decisions of the owner's role, refuse a change or delete with the cancel's code", async () => {
    const CANCEL = /^ERR_FORBIDDEN: \[god:recovery_cancel_not_owner\] /;
    const SETTINGS = GOD_CODES.recovery_cancel_not_owner.also.find((x) => x.sentence.includes("installation settings"))!.sentence;
    await withRollback(db, async () => {
      // the installation's one settings row, written before the act
      await q(`insert into installation_settings (id) values (1) on conflict (id) do nothing`);
      await applyingFixture(["core:record_immutable", "core:range_ended_once"], "installation_settings", "1");
      for (const sql of [`update installation_settings set owner_recovery_email = 'r@example.test'`, `update installation_settings set owner_recovery_started_at = now()`]) {
        await db.exec("savepoint a");
        await expect(q(sql), sql).rejects.toThrow(`ERR_FORBIDDEN: [god:recovery_cancel_not_owner] ${SETTINGS}`);
        await db.exec("rollback to savepoint a");
      }
      // another column of the settings changes; the row with no pending recovery is deleted
      expect(await q(`update installation_settings set remote_mcp_on = not remote_mcp_on returning id`)).toHaveLength(1);
      // inside the act, with no pending recovery, the statement trigger of 0200 lets a TRUNCATE empty the table (rolled back to
      // the savepoint, so the delete below has its row)
      await db.exec("savepoint t");
      await q(`truncate installation_settings`);
      expect(await q(`select id from installation_settings`)).toHaveLength(0);
      await db.exec("rollback to savepoint t");
      expect(await q(`delete from installation_settings returning id`)).toHaveLength(1);
    });
    await withRollback(db, async () => {
      // a TRUNCATE fires no row trigger: inside the act, the statement trigger of 0200 refuses it while a recovery is pending
      // (review4 M5); outside the act (the setting is empty) it empties the table
      const [{ id: d }] = await q<{ id: string }>(`insert into installation_decisions (method, operator, reason, email, request_id) values ('owner-recovery-started', 'fixture', 'fixture', 'r@example.test', $1) returning id`,
        [rid()]);
      await q(`insert into installation_settings (id, owner_recovery_email, owner_recovery_started_at, owner_recovery_decision_id) values (1, 'r@example.test', now(), $1)
        on conflict (id) do update set owner_recovery_email = excluded.owner_recovery_email, owner_recovery_started_at = excluded.owner_recovery_started_at,
        owner_recovery_decision_id = excluded.owner_recovery_decision_id`, [d]);
      await applyingFixture(["core:record_immutable", "core:range_ended_once"], "installation_settings", "1");
      await db.exec("savepoint a");
      await expect(q(`truncate installation_settings`)).rejects.toThrow(`ERR_FORBIDDEN: [god:recovery_cancel_not_owner] ${SETTINGS}`);
      await db.exec("rollback to savepoint a");
      await db.exec("set local cyberos.god_act = ''");
      await q(`truncate installation_settings`);
      expect(await q(`select id from installation_settings`)).toHaveLength(0);
    });
    await withRollback(db, async () => {
      // the first owner's decision: refused, also when the act names core:record_immutable on it
      const [{ id: d }] = await q<{ id: string }>(`insert into installation_decisions (method, actor_id, email, request_id) values ('first-owner', $1, 's@example.test', $2) returning id`,
        [U.stephen, rid()]);
      await applyingFixture(["core:record_immutable"], "installation_decisions", d, "god_delete");
      await db.exec("savepoint a");
      await expect(q(`delete from installation_decisions where id = $1`, [d])).rejects.toThrow(CANCEL);
      await db.exec("rollback to savepoint a");
      await expect(q(`update installation_decisions set actor_id = actor_id where id = $1`, [d])).rejects.toThrow(CANCEL);
    });
  });
});

describe("AC-GOD-01's act part (made testable here; not T-GOD02-03's deciding check)", () => {
  it("a holder grants and revokes GOD by an act that names god:not_owner and god:session_only: refused without them, applied with them, each its entries (revision v0.29, Q32 A, DEC-507; T-GOD03-02)", async () => {
    const before = await head(); const n = await f.count(`god_acts`);
    expect(Object.keys(GOD_OPERATIONS)).toEqual(expect.arrayContaining(["grant_god", "revoke_god"]));
    // without god:session_only the operation would refuse its channel: refused at proposal, nothing stored
    await expect(propose({ op: "grant_god", codes: ["god:not_owner"], kind: "users", id: member, actor: holder }))
      .rejects.toThrow(/the operation grant_god is done only in the organization owner's signed-in browser session \(god:session_only\); a GOD act runs it only when the act names that code/);
    expect(await head()).toBe(before); expect(await f.count(`god_acts`)).toBe(n);
    // with god:session_only but not god:not_owner the holder's grant is refused when it applies, and nothing it did stays
    const r0 = await propose({ op: "grant_god", codes: ["god:session_only"], kind: "users", id: member, actor: holder });
    await expect(approve(r0.act_id, r0.statement_sha256, holder)).rejects.toThrow(/\[god:not_owner\] Only the organization owner grants or revokes GOD/);
    expect(await q(`select 1 from god_holders where user_id = $1 and effective_to is null`, [member])).toHaveLength(0);
    expect(await head()).toBe(before);
    // with both: applied, a grant entry with the holder as granter, then the act's entry
    const r = await propose({ op: "grant_god", codes: ["god:not_owner", "god:session_only"], kind: "users", id: member, actor: holder });
    expect(await approve(r.act_id, r.statement_sha256, holder)).toMatchObject({ status: "applied" });
    expect(await q(`select granted_by from god_holders where user_id = $1 and effective_to is null`, [member])).toEqual([{ granted_by: holder }]);
    const granted = await q<{ entry_kind: string; operation: string; holder_id: string; granter_id: string | null; act_id: string | null }>(
      `select entry_kind, operation, holder_id, granter_id, act_id from god_record where seq > $1 order by seq`, [before]);
    expect(granted.map((e) => [e.entry_kind, e.operation, e.holder_id])).toEqual([["grant", "grant_god", member], ["act", "grant_god", holder]]);
    expect(granted[0].granter_id).toBe(holder); expect(granted[1].act_id).toBe(r.act_id);
    // and the holder revokes it the same way: a revocation entry, then the act's entry
    const mid = await head();
    const v = await propose({ op: "revoke_god", codes: ["god:not_owner", "god:session_only"], kind: "users", id: member, actor: holder });
    expect(await approve(v.act_id, v.statement_sha256, holder)).toMatchObject({ status: "applied" });
    expect(await q(`select 1 from god_holders where user_id = $1 and effective_to is null`, [member])).toHaveLength(0);
    expect((await q<{ entry_kind: string; operation: string }>(`select entry_kind, operation from god_record where seq > $1 order by seq`, [mid]))
      .map((e) => [e.entry_kind, e.operation])).toEqual([["revocation", "revoke_god"], ["act", "revoke_god"]]);
  });
});

describe("only the act functions change an act's state (review round 2, N6; round 3, P3)", () => {
  let act: string;
  beforeAll(async () => { act = (await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: binding, actor: holder })).act_id; });
  it("a direct update of state or applying_txid, a delete, a truncate or an insert by the database's owner is refused", async () => {
    await expect(q(`update god_acts set state = 'applied' where id = $1`, [act])).rejects.toThrow(/only along its declared transitions/);
    await expect(q(`update god_acts set applying_txid = txid_current() where id = $1`, [act])).rejects.toThrow(/only along its declared transitions/);
    await expect(q(`update god_acts set statement = 'x' where id = $1`, [act])).rejects.toThrow(/only a GOD act's state changes/);
    await expect(q(`delete from god_acts where id = $1`, [act])).rejects.toThrow(/never deleted/);
    await expect(q(`truncate god_acts`)).rejects.toThrow(/never deleted/);
    // the staging reset's exemption (tests/db.ts, remote mode; 0064's forbid_truncate the same): the migration role with the setting
    // on truncates, as the reset's cascade through the acts' foreign keys to users needs (review round 3, H1)
    await withRollback(db, async () => {
      await q(`select set_config('cyberos.staging_reset', 'on', true)`);
      await q(`truncate god_acts`);
      expect(await f.count(`god_acts`)).toBe(0);
    });
    expect((await actRow(act)).state).toBe("proposed");
    // and for the migration role alone: the service role with the setting on is refused
    await withRollback(db, async () => {
      await q(`grant truncate on god_acts to service_role`);   // the privilege for this transaction only, so the trigger is what answers
      await q(`select set_config('cyberos.staging_reset', 'on', true)`);
      await db.exec("savepoint t");
      await expect(asRole(db, "service_role", () => q(`truncate god_acts`))).rejects.toThrow(/never deleted/);
      await db.exec("rollback to savepoint t");
    });
    await expect(q(`insert into god_acts (holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, request_id)
      values ($1, 'owner', 'grant_god', '{C-26}', 'users', $5, $2, 's', $3, $4)`, [U.stephen, "0".repeat(64), sha("s"), randomUUID(), U.stephen])).rejects.toThrow(/proposed only by propose_god_act/);
    expect((await actRow(act)).state).toBe("proposed");
  });
  it("an act function clears its flag before it returns: a direct write after it in the same transaction is refused (L3)", async () => {
    await withRollback(db, async () => {
      const a = await propose({ op: "god_delete", codes: ["C-26"], kind: "object_bindings", id: binding, actor: holder });
      const b = await propose({ op: "god_delete", codes: ["C-26"], kind: "decisions", id: decision, actor: holder });
      expect(await cancel(a.act_id, holder)).toMatchObject({ state: "cancelled" });
      expect((await q<{ v: string }>(`select current_setting('cyberos.god_act_fn', true) as v`))[0].v).toBe("");
      await db.exec("savepoint d");
      await expect(q(`update god_acts set state = 'cancelled', decided_at = now() where id = $1`, [b.act_id])).rejects.toThrow(/only along its declared transitions/);
      await db.exec("rollback to savepoint d");
      expect((await actRow(b.act_id)).state).toBe("proposed");
    });
  });
  // PGlite only (staging run 2026-12-09, 42501): this case sets session_replication_role. Hosted Supabase refuses that setting,
  // because its postgres role is not a superuser.
  it.skipIf(!!process.env.STAGING_DATABASE_URL)("the restore of a backup, the declared core writer, loads an act in any state; the same insert without it is refused (H1)", async () => {
    const [row] = await q<Record<string, unknown>>(`select * from god_acts where state = 'applied' limit 1`);
    expect(row).toBeDefined();
    const copy = { ...row, id: randomUUID(), request_id: randomUUID(), run_request_id: randomUUID() };
    const insert = () => q(`insert into god_acts select * from jsonb_populate_record(null::god_acts, $1)`, [JSON.stringify(copy)]);
    await withRollback(db, async () => {
      await db.exec("savepoint i");
      await expect(insert()).rejects.toThrow(/proposed only by propose_god_act/);
      await db.exec("rollback to savepoint i");
      await q(`select set_config('cyberos.core_write', 'restore', true)`);
      await insert();
      expect((await actRow(copy.id as string)).state).toBe("applied");
    });
    // the mark names a declared core writer: with `restore` no longer declared, the same insert is refused (review round 3, L3)
    await withRollback(db, async () => {
      await q(`select set_config('session_replication_role', 'replica', true)`);   // past module_core_writers' own immutability guard
      await q(`delete from module_core_writers where name = 'restore'`);
      await q(`select set_config('session_replication_role', 'origin', true)`);
      await q(`select set_config('cyberos.core_write', 'restore', true)`);
      await db.exec("savepoint i");
      await expect(insert()).rejects.toThrow(/proposed only by propose_god_act/);
      await db.exec("rollback to savepoint i");
    });
  });
  it("the restore mark counts only in a session of the table owner's role: a name alone is refused (ADR-014 point 4; review round 2, H-A)", async () => {
    const [row] = await q<Record<string, unknown>>(`select * from god_acts where state = 'applied' limit 1`);
    const copy = { ...row, id: randomUUID(), request_id: randomUUID(), run_request_id: randomUUID() };
    await withRollback(db, async () => {
      // the service role given the table privilege for this transaction only, so the guard is what answers, not the privilege
      await q(`grant insert on god_acts to service_role`);
      await asRole(db, "service_role", async () => {
        await q(`select set_config('cyberos.core_write', 'restore', true)`);
        await db.exec("savepoint r");
        await expect(q(`insert into god_acts select * from jsonb_populate_record(null::god_acts, $1)`, [JSON.stringify(copy)])).rejects.toThrow(/proposed only by propose_god_act/);
        await db.exec("rollback to savepoint r");
      });
      expect(await f.count(`god_acts where id = $1`, [copy.id])).toBe(0);
    });
  });
  it("the service role holds no privilege on the acts or the tokens: its direct write is refused before the trigger", async () => {
    await expect(asRole(db, "service_role", () => q(`update god_acts set state = 'cancelled' where id = $1`, [act]))).rejects.toThrow(/permission denied/);
    await expect(asRole(db, "service_role", () => q(`select * from god_direction_tokens`))).rejects.toThrow(/permission denied/);
  });
  it("each declared transition, and no other, is accepted for its own act function's flag; applying holds only in its own transaction", async () => {
    await withRollback(db, async () => {
      const tryMove = async (fn: string, to: string, extra = "") => {
        await db.exec("savepoint t");
        try { await q(`select set_config('cyberos.god_act_fn', $1, true)`, [fn]); await q(`update god_acts set state = $2${extra} where id = $1`, [act, to]); await db.exec("release savepoint t"); return true; }
        catch { await db.exec("rollback to savepoint t"); return false; }
      };
      const decided = ", decided_at = now()";
      expect(await tryMove("cancel_god_act", "applied", `, applying_txid = txid_current(), approved_by = '${holder}'${decided}`)).toBe(false);
      expect(await tryMove("approve_god_act", "cancelled", decided)).toBe(false);
      expect(await tryMove("propose_god_act", "applying", `, applying_txid = txid_current(), approved_by = '${holder}'`)).toBe(false);   // not unattended
      expect(await tryMove("", "stale", decided)).toBe(false);
      expect(await tryMove("approve_god_act", "applying", `, applying_txid = 1, approved_by = '${holder}'`)).toBe(false);   // not this transaction's
      expect(await tryMove("cancel_god_act", "cancelled", decided)).toBe(true);
      expect(await tryMove("approve_god_act", "proposed", ", decided_at = null")).toBe(false);   // no way back
    });
    // the declared transitions are god.ts's
    expect(Object.entries(GOD_ACT_TRANSITIONS).flatMap(([a, b]) => b.map((t) => `${a}>${t}`)).sort())
      .toEqual(["applying>applied", "proposed>applying", "proposed>cancelled", "proposed>stale"]);
    expect((await actRow(act)).state).toBe("proposed");
  });
  it("the guard walks god.ts's declaration: of every pair of declared states, exactly the declared transitions pass, each for some act function (T-GOD02-08, audit L-3)", async () => {
    const [base] = await q<Record<string, unknown>>(`select * from god_acts where id = $1`, [act]);
    const fns = ["approve_god_act", "propose_god_act", "cancel_god_act", "use_god_act", ""];
    const passed: string[] = [];
    await withRollback(db, async () => {
      const txid = (await q<{ t: string }>(`select txid_current()::text as t`))[0].t;
      const held = (from: GodActState) => ({
        applying_txid: from === "applying" || from === "applied" ? txid : null,
        approved_by: from === "applying" || from === "applied" ? holder : null,
        decided_at: ["applied", "cancelled", "stale"].includes(from) ? new Date().toISOString() : null,
      });
      for (const from of GOD_ACT_STATES) for (const to of GOD_ACT_STATES) {
        if (from === to) continue;
        // an act in the state `from`, loaded as the restore of a backup loads it (the declared core writer)
        const id = randomUUID();
        await q(`select set_config('cyberos.core_write', 'restore', true)`);
        await q(`insert into god_acts select * from jsonb_populate_record(null::god_acts, $1)`,
          [JSON.stringify({ ...base, id, request_id: randomUUID(), run_request_id: randomUUID(), state: from, used_at: null, used_txid: null, ...held(from) })]);
        await q(`select set_config('cyberos.core_write', '', true)`);
        // the move as its act function makes it: applying with this transaction and an approver, a decision with its time
        const set = to === "applying" && from === "proposed" ? `, applying_txid = txid_current(), approved_by = '${holder}'` : ["applied", "cancelled", "stale"].includes(to) ? ", decided_at = now()" : "";
        for (const fn of fns) {
          await db.exec("savepoint w");
          try {
            await q(`select set_config('cyberos.god_act_fn', $1, true)`, [fn]);
            await q(`update god_acts set state = $2${set} where id = $1`, [id, to]);
            await db.exec("rollback to savepoint w");
            passed.push(`${from}>${to}`);
            break;
          } catch { await db.exec("rollback to savepoint w"); }
        }
      }
    });
    expect(passed.sort()).toEqual(Object.entries(GOD_ACT_TRANSITIONS).flatMap(([a, b]) => (b as readonly string[]).map((t) => `${a}>${t}`)).sort());
  });
});

// revision v0.26.2 (ADR-016 points 1a, 3 and 4; DEC-368; plan §6 row GOD-02): the canonical form of an act's inputs, and an applied
// act used once by use_god_act, the one change to an applied act. The acts use_god_act accepts (run_job, queue_inference and the
// pairing act) are not proposed by this build yet, so the applied acts below are loaded as the restore of a backup loads them (the
// declared core writer, above).
describe("v0.26.2: the canonical form and the use of an applied act (row GOD-02)", () => {
  const canonical = async (v: unknown) => (await q<{ c: string }>(`select god_canonical_json($1::jsonb) as c`, [JSON.stringify(v)]))[0].c;
  it("god_canonical_json writes keys in byte order and no whitespace, the same text whatever the order given, every separator escaped", async () => {
    expect(await canonical({ b: 1, a: [2, { d: null, c: true }], "é": "x", Z: "y", "": [] })).toBe('{"":[],"Z":"y","a":[2,{"c":true,"d":null}],"b":1,"é":"x"}');
    expect(await canonical({ Z: "y", "é": "x", "": [], a: [2, { c: true, d: null }], b: 1 })).toBe(await canonical({ b: 1, a: [2, { d: null, c: true }], "é": "x", Z: "y", "": [] }));
    expect(await canonical({})).toBe("{}");
    expect(await canonical([1.5, "a\"b\\c", false])).toBe('[1.5,"a\\"b\\\\c",false]');
    // a line break, a line or paragraph separator, a C1 control and a direction character are written as escapes: the text is one line
    const odd = await canonical({ k: "a\nb c d\u0085e‮f​g﻿h" });
    expect(odd).toBe('{"k":"a\\nb\\u2028c\\u2029d\\u0085e\\u202ef\\u200bg\\ufeffh"}');
    expect(JSON.parse(odd)).toEqual({ k: "a\nb c d\u0085e‮f​g﻿h" });
    expect([...odd].filter((c) => /[\p{Cc}\p{Cf}]/u.test(c) || c === " " || c === " ")).toEqual([]);
  });
  it("the statement's With line writes the act's arguments in the canonical form, and the statement built again at approval is equal", async () => {
    await withRollback(db, async () => {
      const args = { p_submission_sha256: sub.sha, p_generated_scope: { applies: false } };
      const r = await propose({ op: "gate2_accept", codes: ["C-12", SESSION], kind: "submissions", id: sub.id, actor: holder, args });
      expect(r.statement).toContain(`\nWith: ${await canonical(args)}\n`);
      expect(r.statement).toContain(`With: {"p_generated_scope":{"applies":false},"p_submission_sha256":"${sub.sha}"}`);
      const again = (await q<{ s: string }>(`select god_statement(holder, operation, rule_codes, subject_kind, subject_id, subject_sha256, args,
        directing_user_id, unattended, operation_input) as s from god_acts where id = $1`, [r.act_id]))[0].s;
      expect(again).toBe(r.statement);
    });
  });

  const route = "/api/v1/cron/export";
  /** An applied act loaded as the restore of a backup loads one, inside the caller's transaction. */
  const applied = async (o: { operation: string; codes: string[]; kind: string; subject: string; holderId?: string; decidedAgo?: string; state?: string }) => {
    const id = randomUUID();
    await q(`select set_config('cyberos.core_write', 'restore', true)`);
    await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
               state, applying_txid, approved_by, request_id, decided_at)
             values ($1, $2, coalesce(god_holding_ref($2), 'none:fixture'), $3, $4, $5, $6, $7, 's', $8, $9, case when $9 = 'applied' then 1 end, case when $9 = 'applied' then $2::uuid end,
                     $10, case when $9 = 'applied' then now() - $11::interval end)`,
      [id, o.holderId ?? U.stephen, o.operation, o.codes, o.kind, o.subject, sha(o.subject), sha("s"), o.state ?? "applied", randomUUID(), o.decidedAgo ?? "1 minute"]);
    await q(`select set_config('cyberos.core_write', '', true)`);
    return id;
  };
  const use = (act: string, op: string, kind: string, subject: string, actor: string = U.stephen) =>
    rpc("use_god_act", [act, op, kind, subject, actor]);
  const refusedUse = async (act: string, op: string, kind: string, subject: string, actor: string = U.stephen,
    sentence: string = GOD_CODES.act_not_usable.sentence) => {
    await db.exec("savepoint u");
    await expect(use(act, op, kind, subject, actor)).rejects.toThrow(`ERR_FORBIDDEN: [god:act_not_usable] ${sentence}`);
    await db.exec("rollback to savepoint u");
  };

  it("use_god_act sets an applied run_job act's used_at once, with used_txid this transaction's, and returns its rule codes; a second use is refused", async () => {
    await withRollback(db, async () => {
      const act = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route });
      expect(await use(act, "run_job", "job_route", route)).toEqual(["job:scheduler_only"]);
      const [row] = await q<{ used: boolean; mine: boolean; state: string }>(
        `select used_at = now() as used, used_txid = txid_current() as mine, state from god_acts where id = $1`, [act]);
      expect(row).toEqual({ used: true, mine: true, state: "applied" });
      expect((await q<{ v: string }>(`select current_setting('cyberos.god_act_fn', true) as v`))[0].v).toBe("");   // cleared before it returns
      await refusedUse(act, "run_job", "job_route", route);
    });
  });
  it("a use at a call of another kind, another subject, another holder, an act too old, one without job:scheduler_only, one not applied, or a holder no longer holding GOD, is refused act_not_usable", async () => {
    await withRollback(db, async () => {
      const queued = await applied({ operation: "queue_inference", codes: ["C-06-membership"], kind: "conversations", subject: randomUUID() });
      await refusedUse(queued, "run_job", "job_route", route);                                   // a queue_inference act at a job route
      const job = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route });
      await refusedUse(job, "queue_inference", "job_route", route);                              // the act's operation is another
      await refusedUse(job, "run_job", "job_route", "/api/v1/cron/mirror");                      // another route
      await refusedUse(job, "run_job", "job_route", route, holder);                              // another holder
      await refusedUse(job, "grant_god", "job_route", route);                                    // no operation that is used
      const old = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route, decidedAgo: "16 minutes" });
      await refusedUse(old, "run_job", "job_route", route);
      const uncoded = await applied({ operation: "run_job", codes: ["C-26"], kind: "job_route", subject: route });
      await refusedUse(uncoded, "run_job", "job_route", route);
      const proposed = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route, state: "proposed" });
      await refusedUse(proposed, "run_job", "job_route", route);
      const notGod = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route, holderId: member });
      await refusedUse(notGod, "run_job", "job_route", route, member);
      expect(await f.count(`god_acts where used_at is not null and id = any($1)`, [[queued, job, old, uncoded, proposed, notGod]])).toBe(0);
      // the pairing act: no rule-code condition, its codes returned for the redemption to set aside
      const owner = randomUUID();
      const pairing = await applied({ operation: "create_pairing_code", codes: ["connector:pair_person_only", "core:not_admitted", "channel:approval_needs_session"], kind: "users", subject: owner });
      expect(await use(pairing, "create_pairing_code", "users", owner)).toEqual(["connector:pair_person_only", "core:not_admitted", "channel:approval_needs_session"]);
    });
  });
  it("an act approved under one holding is not usable after GOD is handed over and back: revoked and granted again (security review)", async () => {
    await withRollback(db, async () => {
      const before = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route, holderId: holder });
      const after = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route, holderId: holder });
      expect(await use(before, "run_job", "job_route", route, holder)).toEqual(["job:scheduler_only"]);   // usable under its own holding
      await rpc("revoke_god", [holder, U.stephen, rid()]); await rpc("grant_god", [holder, U.stephen, rid()]);
      expect((await q<{ g: boolean }>(`select is_current_god($1) as g`, [holder]))[0].g).toBe(true);
      await refusedUse(after, "run_job", "job_route", route, holder);
    });
  });
  it("god_act_view gives each applied act's use state and used_at from god_act_use_state(), the one function use_god_act uses (state audit of T-GOD02-08, M-1)", async () => {
    // use_god_act updates by the same function, and its check god_act_usable_codes, which approve_god_act calls too, selects by it
    const useDef = (await q<{ d: string }>(`select pg_get_functiondef('use_god_act(uuid,text,text,text,uuid)'::regprocedure) as d`))[0].d;
    const checkDef = (await q<{ d: string }>(`select pg_get_functiondef('god_act_usable_codes(uuid,text,text,text,uuid)'::regprocedure) as d`))[0].d;
    for (const d of [useDef, checkDef]) expect(d.match(/god_act_use_state\(a\) = 'unused'/g)?.length).toBe(1);
    await withRollback(db, async () => {
      const view = async (act: string) => { const v = await rpc("god_act_view", [act, U.stephen]); return { use_state: v.use_state, used: v.used_at !== null }; };
      const job = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route });
      expect(await view(job)).toEqual({ use_state: "unused", used: false });
      await use(job, "run_job", "job_route", route);
      expect(await view(job)).toEqual({ use_state: "used", used: true });
      const old = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route, decidedAgo: "16 minutes" });
      expect(await view(old)).toEqual({ use_state: "lapsed", used: false });
      const notGod = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route, holderId: member });
      expect(await view(notGod)).toEqual({ use_state: "holding_changed", used: false });
      const uncoded = await applied({ operation: "run_job", codes: ["C-26"], kind: "job_route", subject: route });
      const proposed = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route, state: "proposed" });
      const del = await applied({ operation: "god_delete", codes: ["C-26"], kind: "object_bindings", subject: randomUUID() });
      for (const a of [uncoded, proposed, del]) expect(await view(a)).toEqual({ use_state: "none", used: false });
      // use_god_act uses an act only in the state unused, and refuses the others with act_not_usable
      for (const a of [old, notGod, uncoded, proposed]) await refusedUse(a, "run_job", "job_route", route, a === notGod ? member : U.stephen);
    });
  });
  it("a direct update of used_at, used_txid or operation_input is refused by the trigger, also under use_god_act's flag for any other change", async () => {
    await withRollback(db, async () => {
      const act = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route });
      const tryUpdate = async (fn: string, set: string) => {
        await db.exec("savepoint t");
        try { await q(`select set_config('cyberos.god_act_fn', $1, true)`, [fn]); await q(`update god_acts set ${set} where id = $1`, [act]); await db.exec("release savepoint t"); return true; }
        catch { await db.exec("rollback to savepoint t"); return false; }
      };
      expect(await tryUpdate("", "used_at = now(), used_txid = txid_current()")).toBe(false);
      expect(await tryUpdate("approve_god_act", "used_at = now(), used_txid = txid_current()")).toBe(false);
      expect(await tryUpdate("", `operation_input = '{"a":1}'`)).toBe(false);
      expect(await tryUpdate("use_god_act", `operation_input = '{"a":1}'`)).toBe(false);
      expect(await tryUpdate("use_god_act", "used_at = now(), used_txid = 1")).toBe(false);            // not this transaction's
      expect(await tryUpdate("use_god_act", "used_at = now() - interval '1 hour', used_txid = txid_current()")).toBe(false);
      expect(await tryUpdate("use_god_act", "used_at = now(), used_txid = txid_current(), decided_at = now()")).toBe(false);
      expect(await tryUpdate("use_god_act", "used_at = now(), used_txid = txid_current()")).toBe(true); // the one change
      expect(await tryUpdate("use_god_act", "used_at = now(), used_txid = txid_current()")).toBe(false); // once
      expect(await tryUpdate("use_god_act", "used_at = null, used_txid = null")).toBe(false);
    });
    // an act of an operation that is never used is never changed by it
    const [plain] = await q<{ id: string }>(`select id from god_acts where state = 'applied' and operation = 'set_notice_setting' limit 1`);
    await withRollback(db, async () => {
      await q(`select set_config('cyberos.god_act_fn', 'use_god_act', true)`);
      await expect(q(`update god_acts set used_at = now(), used_txid = txid_current() where id = $1`, [plain.id])).rejects.toThrow(/used once, by use_god_act/);
    });
  });
  it("the canonical form is linear: 80,000 characters of U+200B in under 10 s, and 160,000 under 24 times the time of 20,000 (review rounds 8, A-M2, 9, A-L1, and 10, A-L1)", async () => {
    const timed = async (n: number) => {
      const t0 = performance.now();
      const out = await canonical({ k: "\u200b".repeat(n) });
      const ms = performance.now() - t0;
      expect(out).toBe(`{"k":"${"\\u200b".repeat(n)}"}`);
      return ms;
    };
    await timed(1000);   // warm
    expect(await timed(80000)).toBeLessThan(10_000);
    // lengths 20,000 and 160,000 interleaved, three runs each, the fastest of each kept: eight times the length, under 24 times
    // the time (a quadratic form would take about 64 times)
    const small: number[] = []; const large: number[] = [];
    for (let i = 0; i < 3; i++) { small.push(await timed(20000)); large.push(await timed(160000)); }
    expect(Math.min(...large) / Math.min(...small)).toBeLessThan(24);
  }, 120_000);
  it("a queue_inference act's use names the act for the transaction in cyberos.god_act; a run_job act's use does not (review round 8, A-L1)", async () => {
    const named = async () => (await q<{ v: string }>(`select coalesce(current_setting('cyberos.god_act', true), '') as v`))[0].v;
    await withRollback(db, async () => {
      const conversation = randomUUID();
      const act = await applied({ operation: "queue_inference", codes: ["C-06-membership"], kind: "conversations", subject: conversation });
      expect(await named()).toBe("");
      expect(await use(act, "queue_inference", "conversations", conversation)).toEqual(["C-06-membership"]);
      expect(await named()).toBe(act);
    });
    await withRollback(db, async () => {
      const job = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route });
      expect(await use(job, "run_job", "job_route", route)).toEqual(["job:scheduler_only"]);
      expect(await named()).toBe("");
    });
  });
  it("a use inside another act function's work, its flag already set on entry, is refused act_not_usable (review round 8, A-L4)", async () => {
    await withRollback(db, async () => {
      const job = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route });
      for (const fn of ["approve_god_act", "use_god_act"]) {
        await q(`select set_config('cyberos.god_act_fn', $1, true)`, [fn]);
        await refusedUse(job, "run_job", "job_route", route, U.stephen, GOD_CODES.act_not_usable.also[0].sentence);   // its own sentence (round 9, A-L4)
      }
      await q(`select set_config('cyberos.god_act_fn', '', true)`);
      expect(await use(job, "run_job", "job_route", route)).toEqual(["job:scheduler_only"]);   // the same act, usable outside it
    });
  });
  it("each operation is used only with its own subject kind: an act stored with another kind is refused act_not_usable (review round 8, A-L5)", async () => {
    await withRollback(db, async () => {
      const person = randomUUID();
      const jobOnUser = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "users", subject: person });
      await refusedUse(jobOnUser, "run_job", "users", person);
      const queuedOnRoute = await applied({ operation: "queue_inference", codes: ["C-06-membership"], kind: "job_route", subject: route });
      await refusedUse(queuedOnRoute, "queue_inference", "job_route", route);
      const conversation = randomUUID();
      const pairingOnConversation = await applied({ operation: "create_pairing_code", codes: ["core:not_admitted", "channel:approval_needs_session"], kind: "conversations", subject: conversation });
      await refusedUse(pairingOnConversation, "create_pairing_code", "conversations", conversation);
      expect(await f.count(`god_acts where used_at is not null and id = any($1)`, [[jobOnUser, queuedOnRoute, pairingOnConversation]])).toBe(0);
    });
  });
  it("a use holds the GOD record's lock in its shared form until the transaction ends (review round 8, A-L6)", async () => {
    const held = (mode: string) => q<{ n: number }>(`select count(*)::int as n from pg_locks where locktype = 'advisory' and mode = $1
      and coalesce(pid, pg_backend_pid()) = pg_backend_pid() and objsubid = 1
      and classid = ((hashtextextended('god:record', 0) >> 32) & 4294967295)::oid and objid = (hashtextextended('god:record', 0) & 4294967295)::oid`, [mode]);
    await withRollback(db, async () => {
      const job = await applied({ operation: "run_job", codes: ["job:scheduler_only"], kind: "job_route", subject: route });
      expect((await held("ShareLock"))[0].n).toBe(0);
      await use(job, "run_job", "job_route", route);
      expect([(await held("ShareLock"))[0].n, (await held("ExclusiveLock"))[0].n]).toEqual([1, 0]);
    });
  });
  it.skipIf(!process.env.STAGING_DATABASE_URL)("two connections use one act at once: the second waits for the first's commit, then is refused act_not_usable (review round 8, A-L7)", async () => {
    await withSessions(db, 2, async ([s1, s2]) => {
      const act = randomUUID();
      await s1.query("begin");
      await s1.query(`select set_config('cyberos.core_write', 'restore', true)`);
      await s1.query(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                 state, applying_txid, approved_by, request_id, decided_at)
               values ($1, $2, coalesce(god_holding_ref($2), 'none:fixture'), 'run_job', '{job:scheduler_only}', 'job_route', $3, $4, 's', $5, 'applied', 1, $2,
                       $6, now() - interval '1 minute')`, [act, U.stephen, route, sha(route), sha("s"), randomUUID()]);
      await s1.query("commit");
      await s1.query("begin"); await s2.query("begin");
      const first = await s1.query(`select use_god_act($1, 'run_job', 'job_route', $2, $3) as c`, [act, route, U.stephen]) as { rows: { c: string[] }[] };
      expect(first.rows[0].c).toEqual(["job:scheduler_only"]);
      const second = s2.query(`select use_god_act($1, 'run_job', 'job_route', $2, $3) as c`, [act, route, U.stephen]).then(() => "used", (e: Error) => e.message);
      for (let i = 0; i < 100; i++) {
        if ((await db.query<{ w: string | null }>(`select wait_event_type as w from pg_stat_activity where pid = $1`, [s2.pid])).rows[0]?.w === "Lock") break;
        await new Promise((r) => setTimeout(r, 50));
      }
      expect((await db.query<{ w: string | null }>(`select wait_event_type as w from pg_stat_activity where pid = $1`, [s2.pid])).rows[0].w).toBe("Lock");
      await s1.query("commit");
      expect(await second).toContain("[god:act_not_usable]");
      await s2.query("rollback");
    });
  });
  it("the subject id is text (ADR-016 point 1a): a record kind's subject named by anything but its id is refused, nothing stored", async () => {
    const before = await f.count(`god_acts`);
    await expect(propose({ op: "create_package", codes: ["C-26"], kind: "projects", id: "/api/v1/cron/export", sha: "0".repeat(64), actor: holder }))
      .rejects.toThrow(/a GOD act names a record of a declared kind by its id/);
    expect(await f.count(`god_acts`)).toBe(before);
    expect((await q<{ t: string }>(`select format_type(atttypid, atttypmod) as t from pg_attribute where attrelid = 'god_acts'::regclass and attname = 'subject_id'`))[0].t).toBe("text");
  });
});

describe("the end of an admission and a GOD change of an admission (revision v0.27.3, DEC-457; T-CH01-01)", () => {
  const UNDO = "The record changes in place: the organization owner's admit act admits the person again, but it gives back none of what ended with the admission; the GOD record keeps the fingerprint of what was there before.";
  const endArgs = JSON.stringify({ p_reason: "Left the organization" });
  /** S proposes an act of end_admission for this person, with the channel code an approval needs (revision v0.27.1). */
  const proposeEnd = async (d: Pick<Db, "query">, x: string) => {
    const subject = (await d.query<{ d: string }>(`select god_act_subject_sha256('end_admission', 'users', $1, god_operation_input('end_admission', $2::jsonb, $1)) as d`, [x, endArgs])).rows[0].d;
    return (await d.query<{ r: { act_id: string; statement_sha256: string; statement: string } }>(`select propose_god_act('end_admission', $1::jsonb, 'users', $2, $3, $4::jsonb, null, null, $5, $6) as r`,
      [JSON.stringify(["core:not_owner", "channel:approval_needs_session"]), x, subject, endArgs, U.stephen, rid()])).rows[0].r;
  };
  it("the undo note of end_admission says that the admit act admits the person again and that nothing that ended comes back; the act still ends the admission", async () => {
    expect(GOD_OPERATIONS.end_admission.undo).toBe(UNDO);
    await withRollback(db, async () => {
      const x = await f.person("Leaving Person");
      const act = await proposeEnd(db, x);
      expect(part(act.statement, 2)[0]).toBe(UNDO);
      // an act of end_admission stays allowed (revision v0.27.3 Q3 A)
      expect(await approve(act.act_id, act.statement_sha256, U.stephen)).toMatchObject({ status: "applied" });
      expect((await q<{ at: string | null }>(`select admitted_at as at from users where id = $1`, [x]))[0].at).toBeNull();
    });
  });
  it("at the upgrade to the migration of revision v0.27.3, a proposed change of an admission and a proposed end of an admission become stale at approval", async () => {
    const old = await openLocalAt("0167");
    try {
      await seed(old);
      const x = randomUUID(); const y = randomUUID();
      for (const id of [x, y]) await old.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, `upgrade-${id.slice(0, 8)}@example.test`]);
      // before the migration, a GOD change of admitted_at is proposed: the gap of review H1
      const args = JSON.stringify({ p_fields: { admitted_at: null } });
      const subject = (await old.query<{ d: string }>(`select god_act_subject_sha256('god_change', 'users', $1, god_operation_input('god_change', $2::jsonb, $1)) as d`, [x, args])).rows[0].d;
      const proposeChange = () => old.query<{ r: { act_id: string; statement_sha256: string } }>(`select propose_god_act('god_change', $1::jsonb, 'users', $2, $3, $4::jsonb, null, null, $5, $6) as r`,
        [JSON.stringify(["C-26"]), x, subject, args, U.stephen, rid()]);
      const change = (await proposeChange()).rows[0].r;
      const end = await proposeEnd(old, y);
      // a control: a change of another field of the same row stays valid after the migration
      const renameArgs = JSON.stringify({ p_fields: { display_name: "Renamed" } });
      const renameSubject = (await old.query<{ d: string }>(`select god_act_subject_sha256('god_change', 'users', $1, god_operation_input('god_change', $2::jsonb, $1)) as d`, [x, renameArgs])).rows[0].d;
      const rename = (await old.query<{ r: { act_id: string; statement_sha256: string } }>(`select propose_god_act('god_change', $1::jsonb, 'users', $2, $3, $4::jsonb, null, null, $5, $6) as r`,
        [JSON.stringify(["C-26"]), x, renameSubject, renameArgs, U.stephen, rid()])).rows[0].r;
      await old.exec(readFileSync(join(__dirname, "../supabase/migrations/0168_god_change_admission.sql"), "utf8"));
      const approveOld = async (a: { act_id: string; statement_sha256: string }) =>
        (await old.query<{ r: Record<string, unknown> }>(`select approve_god_act($1, $2, $3, $4) as r`, [a.act_id, a.statement_sha256, U.stephen, rid()])).rows[0].r;
      // the change now has the cause user-admission, and the statement of the end has the new undo note: both are stale
      expect(await approveOld(change)).toMatchObject({ status: "stale" });
      expect(await approveOld(end)).toMatchObject({ status: "stale" });
      const admitted = (await old.query<{ n: string }>(`select count(*) as n from users where id = any($1::uuid[]) and admitted_at is not null`, [[x, y]])).rows[0].n;
      expect(Number(admitted)).toBe(2);
      expect(await approveOld(rename)).toMatchObject({ status: "applied" });
      // the same change, proposed again, is refused at proposal. The database is at 0168: its cause user-admission went with 0178
      // (T-GOD03-03), so the test writes 0168's sentence here, up to the words that 0176 removed
      await expect(proposeChange()).rejects.toThrow("ERR_FORBIDDEN: [god:not_owner] A change of a person's record never changes their admission");
    } finally { await old.close(); }
  }, 120_000);
});

// T-GOD02-14 (REQ-GOD-05, REQ-KEY-08; AC-108; plan section 6 row 108; constitution v0.18, C-32; migration god_secret_inputs). The
// refused acts are the acts of the probe that found the fault. Security-sensitive.
describe("no secret value in the inputs of a GOD act (AC-108)", () => {
  const KEY_CODES = ["C-26"], NO_KEY = "[god:secret_in_input]";
  const inputDigest = async (op: string, kind: string, id: string, args: object) =>
    (await q<{ s: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as s`, [op, kind, id, JSON.stringify(args)]))[0].s;
  const act = async (op: string, kind: string, id: string, args: Record<string, unknown>, codes = KEY_CODES) =>
    propose({ op, codes, kind, id, args, actor: U.stephen, sha: await inputDigest(op, kind, id, args) });
  const run = async (op: string, kind: string, id: string, args: Record<string, unknown>, codes = KEY_CODES) => {
    const r = await act(op, kind, id, args, codes); expect(r.status, op).toBe("proposed"); return approve(r.act_id, r.statement_sha256, U.stephen);
  };
  const installation = async () => (await q<{ i: string }>(`select god_installation_id()::text as i`))[0].i;
  /** Every value that a refused act carried, so that the scan of all tables can look for it. */
  const typed: string[] = [];
  const secret = (name: string) => { const v = Buffer.from(`${name}-`.repeat(6)).toString("base64"); typed.push(v); return v; };
  let profile: string; let key: string;
  beforeAll(async () => {
    profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true) returning id`, [`secret-inputs-${randomUUID()}`]))[0].id;
    key = randomUUID();
    await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values ($1, $2, 'organization', 'anthropic', 'saved', $3, $4, 1, $5)`,
      [key, profile, "Q".repeat(40), "n".repeat(16), U.stephen]);
  });
  const credential = async () => (await q<{ id: string }>(`select id from service_credentials limit 1`))[0]?.id ?? (await (async () => {
    await rpc("register_service_identity", ["Secret input agent", U.stephen, false, new Date(Date.now() + 864e5).toISOString(), sha(randomUUID()), U.stephen, rid()]);
    return q<{ id: string }>(`select id from service_credentials limit 1`);
  })())[0].id;

  it("each act that carries a secret is refused by the field's name, and no table keeps the value", async () => {
    const future = new Date(Date.now() + 864e5).toISOString(), inst = await installation(), cred = await credential();
    const save = { p_key_id: randomUUID(), p_owner_kind: "organization", p_kek_version: 1 };
    const plain = "PAIRCODE-1234-5678-ABCD", token = `cyos_dir_${"D".repeat(43)}`, svc = `cyos_svc_${"C".repeat(43)}`; typed.push(plain, token, svc);
    const cases: [string, string, string, Record<string, unknown>, string, string[]?][] = [
      ["save_provider_key", "profiles", profile, { ...save, p_ciphertext: secret("save"), p_nonce: "bm9uY2Vub25jZW5v" }, "p_ciphertext, p_nonce"],
      ["save_provider_key", "profiles", profile, save, "p_ciphertext"],   // always refused, also without the two fields
      ["god_change", "provider_keys", key, { p_fields: { ciphertext: secret("change"), state: "saved" } }, "ciphertext"],
      ["god_change", "provider_keys", key, { p_fields: { nonce: "bm9uY2Vub25jZTEx" } }, "nonce"],
      ["god_change", "provider_keys", key, { p_fields: { ciphertext: null } }, "ciphertext"],
      ["register_service_identity", "installation", inst, { p_name: "x", p_answerable: U.stephen, p_unattended: false, p_expires_at: future, p_credential_sha256: svc }, "p_credential_sha256", [SESSION]],
      ["approve_pairing", "users", U.stephen, { p_code_sha256: plain, p_client: "cyberos cli", p_device_label: "x", p_source: "cli", p_code_challenge: "E".repeat(43), p_redirect_uri: "http://127.0.0.1:9/cb" }, "p_code_sha256", [SESSION]],
      ["god_change", "service_credentials", cred, { p_fields: { credential_sha256: token } }, "credential_sha256", ["god:not_owner", "C-26"]],
      ["god_change", "service_credentials", cred, { p_fields: { credential_sha256: "A".repeat(64) } }, "credential_sha256", ["god:not_owner", "C-26"]],   // upper case is no digest here
      ["god_change", "service_credentials", cred, { p_fields: { credential_sha256: 5 } }, "credential_sha256", ["god:not_owner", "C-26"]],
      ["god_change", "devices", randomUUID(), { p_fields: { token_hash: token } }, "token_hash"],
      ["god_change", "installation_settings", "1", { p_fields: { mail_digest: plain } }, "mail_digest", ["god:not_owner", "C-26"]],
    ];
    const count = async () => (await q(`select (select count(*)::int from god_acts) as acts, (select count(*)::int from request_log) as log, (select count(*)::int from god_record) as entries`))[0];
    const before = await count();
    for (const [op, kind, id, args, field, codes] of cases) {
      const e = await propose({ op, codes: codes ?? KEY_CODES, kind, id, args, actor: U.stephen, sha: "0".repeat(64) }).catch((x: Error) => x);
      expect(e, `${op} ${field}`).toBeInstanceOf(Error);
      expect(e.message, op).toBe(`ERR_UNPROCESSABLE: ${NO_KEY} ${GOD_CODES.secret_in_input.sentence} Detail: ${field}`);
    }
    // a form in which the check of the fields sees no value: refused by the shape, and neither the value nor the name is repeated
    const hidden = secret("hidden"), SHAPE = "ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the fields to change are an object, and each name is a field of the record";
    for (const p_fields of [[{ ciphertext: hidden }], `{"ciphertext": "${hidden}"}`, { p_fields: { ciphertext: hidden } }, { CIPHERTEXT: hidden }, { "ciphertext ": hidden }, { '"ciphertext"': hidden },
      { cipher_text: hidden }, { state: "saved", [hidden]: 1 }, null, undefined]) {
      const e = await propose({ op: "god_change", codes: KEY_CODES, kind: "provider_keys", id: key, args: { p_fields }, actor: U.stephen, sha: "0".repeat(64) }).catch((x: Error) => x);
      expect((e as Error).message, JSON.stringify(p_fields)).toBe(SHAPE);
    }
    for (const args of [{ ciphertext: hidden }, { p_fields: { state: "saved" }, p_other: hidden }])   // an input that god_change does not take
      expect((await propose({ op: "god_change", codes: KEY_CODES, kind: "provider_keys", id: key, args, actor: U.stephen, sha: "0".repeat(64) }).catch((x: Error) => x) as Error).message).toContain("[core:input_shape]");
    expect(await count()).toEqual(before);
    for (const { t } of await q<{ t: string }>(`select tablename::text as t from pg_tables where schemaname = 'public'`)) {
      const rows = JSON.stringify((await q<{ r: unknown }>(`select jsonb_agg(to_jsonb(x)) as r from public."${t}" x`))[0].r) ?? "";
      expect(typed.filter((v) => rows.includes(v)), t).toEqual([]);
    }
  });
  it("an agent that runs unattended is refused the same, before anything is applied", async () => {
    const id = (await rpc("register_service_identity", ["Secret input job", U.stephen, true, new Date(Date.now() + 864e5).toISOString(), sha(randomUUID()), U.stephen, rid()])).identity_id as string;
    await rpc("grant_god", [id, "This job may act alone.", U.stephen, rid(), "session"]);
    const at = await head();
    await expect(propose({ op: "god_change", codes: KEY_CODES, kind: "provider_keys", id: key, args: { p_fields: { ciphertext: "R".repeat(40) } }, actor: id })).rejects.toThrow(NO_KEY);
    expect(await head()).toBe(at);
    await rpc("retire_service_identity", [id, U.stephen, rid()]);
  });
  it("a digest, a null and a digest of content apply as before; a key row still changes its state and is deleted", async () => {
    const future = new Date(Date.now() + 864e5).toISOString();
    expect(await run("register_service_identity", "installation", await installation(),
      { p_name: `digest ${randomUUID()}`, p_answerable: U.stephen, p_unattended: false, p_expires_at: future, p_credential_sha256: sha(randomUUID()) }, [SESSION])).toMatchObject({ status: "applied" });
    await q(`insert into installation_settings (id) values (1) on conflict (id) do nothing`);
    expect(await act("god_change", "installation_settings", "1", { p_fields: { mail_digest: null } }, ["god:not_owner", "C-26"])).toMatchObject({ status: "proposed" });
    expect(await run("set_profile_enabled", "profiles", profile, { p_enabled: false, p_conditions_sha256: null }, ["core:not_owner", SESSION])).toMatchObject({ status: "applied" });
    expect(await run("god_change", "provider_keys", key, { p_fields: { state: "invalid" } })).toMatchObject({ status: "applied" });
    expect((await q(`select state from provider_keys where id = $1`, [key]))).toEqual([{ state: "invalid" }]);
    expect(await run("god_delete", "provider_keys", key, {})).toMatchObject({ status: "applied" });
    expect(await q(`select 1 from provider_keys where id = $1`, [key])).toEqual([]);
  });
  it("an act proposed before the migration that holds such a value waits for nobody, and its approval makes it stale with the reason", async () => {
    await withRollback(db, async () => {
      const cred = await credential();
      const r = await act("god_change", "service_credentials", cred, { p_fields: { credential_sha256: "0".repeat(64) } }, ["god:not_owner", "C-26"]);
      expect(await rpc("god_act_view", [r.act_id, U.stephen])).toMatchObject({ approval_state: "waits", can_approve: true });
      await q(`alter table god_acts disable trigger user`);   // rolled back at the end
      await q(`update god_acts set args = '{"p_fields": {"credential_sha256": "a plain credential"}}'::jsonb where id = $1`, [r.act_id]);
      expect(await rpc("god_act_view", [r.act_id, U.stephen])).toMatchObject({ approval_state: "secret_in_input", can_approve: false, can_cancel: true });
      expect((await q<{ w: boolean }>(`select god_act_awaits(a, $2) as w from god_acts a where id = $1`, [r.act_id, U.stephen]))[0].w).toBe(false);
      const at = await head();
      expect(await approve(r.act_id, r.statement_sha256, U.stephen)).toMatchObject({ status: "stale", state: "stale", reason: "secret_in_input" });
      expect(await head()).toBe(at);
    });
  });
  // the decision for each digest of the schema: a digest of a secret, which god_secret_fields() declares, or a digest of content
  const SECRET_DIGESTS = ["approve_pairing(p_code_sha256)", "devices.token_hash", "god_direction_tokens.token_sha256", "installation_settings.mail_digest", "paired_credentials.hash",
    "pairing_authorizations.code_sha256", "pairing_codes.code_sha256", "register_service_identity(p_credential_sha256)", "rotate_service_credential(p_credential_sha256)",
    "service_credentials.credential_sha256", "shell_handovers.code_hash"];
  const CONTENT_DIGESTS = `
    adapter_migrations.report_sha256 approval_requests.subject_sha256 bootstrap_loads.bundle_sha256 capability_reconciliations.state_sha256 context_selections.content_sha256
    contributions.subject_sha256 decisions.subject_sha256 device_attestations.config_sha256 draft_versions.content_sha256 entitlement_files.key_fingerprint entitlement_signers.fingerprint
    evidence_items.object_sha256 export_runs.manifest_sha256 exports.manifest_sha256 generation_contracts.contract_sha256 generation_contracts.recipe_sha256 god_acts.statement_sha256
    god_acts.subject_sha256 god_holders.standing_statement_sha256 god_record.before_sha256 god_record.entry_sha256 god_record.prev_sha256 god_record.statement_sha256 god_record.subject_sha256
    handoffs.manifest_sha256 handoffs.revision_sha256 independent_reviews.report_sha256 independent_reviews.subject_sha256 inference_jobs.material_sha256 inference_jobs.request_sha256
    installation_decisions.statement_sha256 journal.chain_sha256 journal.prev_sha256 journal.row_sha256 mirror_parity_runs.hash_cursor module_events.record_sha256 object_access_log.sha256
    object_bindings.sha256 object_line_digests.sha256 object_mirror_log.sha256 object_uploads.sha256 objects.sha256 overrides.subject_sha256 package_revisions.content_sha256 profile_enablements.conditions_sha256
    profiles.evaluation_sha256 projections.manifest_sha256 projections.revision_sha256 projections.template_digest recovery_claims.sha256 recovery_imports.manifest_sha256
    releases.config_sha256 releases.content_sha256 request_log.args_sha256 reviews.subject_sha256 run_manifests.contract_sha256 submission_reviews.subject_sha256 submissions.content_sha256
    submissions.output_sha256 submissions.revision_sha256 add_catalog_profile(p_evaluation_sha256) apply_adapter_migration(p_report_sha256) bind_attachment(p_verified_sha256)
    create_generation_contract(p_recipe_sha256) edit_note(p_expected_sha256) gate1_approve(p_subject_sha256) gate2_accept(p_submission_sha256) mark_ready(p_subject_sha256) raise_finding(p_submission_sha256)
    reconcile_capability(p_state_sha256) record_assessment(p_submission_sha256) record_attestation(p_config_sha256) record_handoff(p_revision_sha256)
    record_independent_review_delivery(p_subject_sha256) record_independent_review_revision(p_subject_sha256) record_override(p_subject_sha256) record_projection(p_revision_sha256)
    record_release(p_config_sha256) record_review(p_subject_sha256) record_run_manifest(p_contract_sha256) record_submission_review(p_submission_sha256) set_member_keys(p_statement_sha256)
    set_profile_enabled(p_conditions_sha256) stage_attachment(p_sha256) submit_delivery(p_output_sha256) submit_delivery(p_revision_sha256)`.trim().split(/\s+/);
  it("each digest column and each digest input of an operation is in one of the two lists, and the database declares the first", async () => {
    const cols = await q<{ c: string }>(`select c.relname || '.' || a.attname as c from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped
        and (a.attname ~ '(sha256|hash)$' or exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'c'
             and pg_get_constraintdef(k.oid) ~ ('\\m' || a.attname || ' ~ ''\\^\\[0-9a-f\\]\\{64\\}\\$''')))`);
    const inputs = await q<{ c: string }>(`select distinct o.name || '(' || x || ')' as c from god_act_operations() o join pg_proc p on p.proname = o.fn and p.pronamespace = 'public'::regnamespace,
      unnest(p.proargnames) x where x ~ '(sha256|hash)$'`);
    expect([...cols, ...inputs].map((r) => r.c).sort()).toEqual([...SECRET_DIGESTS, ...CONTENT_DIGESTS].sort());
    const declared = await q<{ f: string; kind: string }>(`select case place when 'column' then owner || '.' || field else owner || '(' || field || ')' end as f, kind from god_secret_fields()`);
    expect(declared.filter((r) => r.kind === "digest").map((r) => r.f).sort()).toEqual(SECRET_DIGESTS);
    expect(declared.filter((r) => r.kind !== "digest").map((r) => `${r.kind} ${r.f}`).sort()).toEqual(["never provider_keys.ciphertext", "never provider_keys.nonce",
      "never save_provider_key(p_ciphertext)", "never save_provider_key(p_nonce)"]);
  });
  it("the migration revokes a device whose stored value is no digest and takes the value out of the table, and says how many", async () => {
    const dir = join(__dirname, "..", "supabase", "migrations"), files = readdirSync(dir).filter((x) => x.endsWith(".sql")).sort();
    const at = files.findIndex((x) => x.endsWith("_god_secret_inputs.sql")); const old = await openLocalAt(files[at - 1].slice(0, 4));
    try {
      await seed(old); const good = sha("a device token");
      const add = async (name: string, hash: string, revoked: string | null) => (await old.query<{ id: string }>(`insert into devices (user_id, name, token_hash, revoked_at) values ($1, $2, $3, $4) returning id`, [U.stephen, name, hash, revoked])).rows[0].id;
      const kept = await add("kept", good, null), bad = await add("plain", "a plain device token", null), gone = await add("revoked", "an old plain token", "2026-01-01T00:00:00Z");
      const said: string[] = [];
      await old.exec(readFileSync(join(dir, files[at]), "utf8"), { onNotice: (n) => said.push(String(n.message)) });
      const row = async (id: string) => (await old.query<{ token_hash: string; revoked_at: Date | null }>(`select token_hash, revoked_at from devices where id = $1`, [id])).rows[0];
      expect(await row(kept)).toEqual({ token_hash: good, revoked_at: null });
      expect(await row(bad)).toEqual({ token_hash: sha(`${bad}a plain device token`), revoked_at: expect.any(Date) });
      expect(await row(gone)).toEqual({ token_hash: sha(`${gone}an old plain token`), revoked_at: new Date("2026-01-01T00:00:00Z") });
      expect(said).toContain("god_secret_inputs: 1 device(s) revoked; the stored value of 2 device(s) replaced");
      await expect(add("again", "a plain token", null)).rejects.toThrow(/devices_token_hash_check/);
    } finally { await old.close(); }
  }, 120_000);
});
