// T-GOD02-01 deciding evidence, plan §6 row 88's record part (spec SPEC v0.18 §26 REQ-GOD-06, REQ-GOD-07, AC-88; ADR-016 point 5;
// migration 0146). On an installation at migration 0145 holding GOD grants, revocations and recorded overrides, with times that
// tie, migration 0146 carries each into the GOD record, before any other entry, in time order (at the same time a grant, then an
// override, then a revocation), each of kind `carried` with its fields as recorded and its whole source row, its statement marked
// as not recorded before SPEC v0.18 (god.ts, GOD_CARRIED_STATEMENT) and no statement digest; the chain verifies from the first
// entry; each entry is one `god_record_entry` event; the grants, revocations and overrides themselves, and what the override
// badges and counts read (overrides_for_project, overrides_for_subject), are as before. The installer's upgrade carrying the
// same is tests/installer/upgrade_god.test.ts.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { openLocalAt, seed, U } from "./db";
import { GOD_CARRIED_OPERATIONS, GOD_CARRIED_STATEMENT, GOD_RULE_CODES } from "@/domain/god";

const MIGRATION = readFileSync(join(__dirname, "../supabase/migrations/0146_god_record.sql"), "utf8");
const T = (m: number) => `2026-11-0${m}T08:00:00.123456+00:00`;
const SHA = "d".repeat(64);
type Entry = { seq: number; entry_kind: string; operation: string; holder_id: string; holder_kind: string; approver_id: string | null;
  granter_id: string | null; occurred_at: string; rule_codes: string[]; subject_kind: string | null; subject_id: string | null;
  subject_sha256: string | null; statement: string; statement_sha256: string | null; act_id: string | null; before_sha256: string | null;
  content_gone: boolean; cites_seq: number | null; carried: { table: string; row: Record<string, unknown> } };

let db: PGlite; let project: string; let revision: string;
const ids = { gStephen: randomUUID(), gDemo: randomUUID(), gOutsider: randomUUID(), o1: randomUUID(), o2: randomUUID() };
let before: Record<string, unknown>;
const snapshotOf = async () => ({
  holders: (await db.query(`select * from god_holders order by id`)).rows,
  overrides: (await db.query(`select * from overrides order by id`)).rows,
  project: (await db.query(`select overrides_for_project($1) as r`, [project])).rows,
  subject: (await db.query(`select overrides_for_subject('revision', $1) as r`, [revision])).rows,
});

beforeAll(async () => {
  db = await openLocalAt("0145");
  await db.exec(`set timezone to 'UTC'`);
  ({ project } = await seed(db));
  const pkg = (await db.query<{ id: string }>(`insert into packages (project_id, title, created_by) values ($1, 'Carried', $2) returning id`, [project, U.stephen])).rows[0].id;
  revision = (await db.query<{ id: string }>(`insert into package_revisions (package_id, project_id, rev, content, content_sha256, status, created_by)
    values ($1, $2, 1, '{}'::jsonb, $3, 'approved', $4) returning id`, [pkg, project, SHA, U.stephen])).rows[0].id;
  // S since day 1, never revoked; Demo granted on day 2 and revoked on day 4; the outsider granted on day 4, as Demo's revocation
  await db.query(`insert into god_holders (id, user_id, effective_from, granted_by) values ($1, $2, $3, $2)`, [ids.gStephen, U.stephen, T(1)]);
  await db.query(`insert into god_holders (id, user_id, effective_from, granted_by, effective_to, revoked_by) values ($1, $2, $3, $4, $5, $4)`,
    [ids.gDemo, U.demo, T(2), U.stephen, T(4)]);
  await db.query(`insert into god_holders (id, user_id, effective_from, granted_by) values ($1, $2, $3, $4)`, [ids.gOutsider, U.outsider, T(4), U.stephen]);
  // overrides on day 3 and, tying with the grant and the revocation, on day 4
  for (const [id, rule, at] of [[ids.o1, "C-11", T(3)], [ids.o2, "C-10", T(4)]])
    await db.query(`insert into overrides (id, project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, created_at, request_id)
      values ($1, $2, $3, 'revision', $4, $5, $6, 'Synthetic rationale.', $7, $8)`, [id, project, rule, revision, SHA, U.demo, at, randomUUID()]);
  before = await snapshotOf();
  await db.exec(MIGRATION);
});
afterAll(async () => { await db.close(); });

const carried = async () => (await db.query<Entry>(`select seq::int as seq, entry_kind, operation, holder_id, holder_kind, approver_id, granter_id,
  to_char(occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"+00:00"') as occurred_at, rule_codes, subject_kind, subject_id, subject_sha256,
  statement, statement_sha256, act_id, before_sha256, content_gone, cites_seq::int as cites_seq, carried from god_record order by seq`)).rows;

describe("the upgrade carries every grant, revocation and override into the record (AC-88)", () => {
  it("one carried entry each, first in the record, in time order: a grant, then an override, then a revocation at the same time", async () => {
    const e = await carried();
    expect(e.map((x) => [x.seq, x.operation, x.occurred_at, (x.carried.row as { id: string }).id])).toEqual([
      [1, "grant", T(1), ids.gStephen],
      [2, "grant", T(2), ids.gDemo],
      [3, "record_override", T(3), ids.o1],
      [4, "grant", T(4), ids.gOutsider],
      [5, "record_override", T(4), ids.o2],
      [6, "revocation", T(4), ids.gDemo],
    ]);
    expect(new Set(e.map((x) => x.entry_kind))).toEqual(new Set(["carried"]));
    expect([...new Set(e.map((x) => x.operation))].sort()).toEqual([...GOD_CARRIED_OPERATIONS].sort());
  });
  it("each with its fields as recorded: holder, approver, granter, rule and subject; nothing an act would add", async () => {
    const e = await carried();
    const common = { entry_kind: "carried", holder_kind: "person", act_id: null, before_sha256: null, content_gone: false, cites_seq: null };
    expect(e[0]).toMatchObject({ ...common, holder_id: U.stephen, approver_id: U.stephen, granter_id: U.stephen, rule_codes: [], subject_kind: null, subject_id: null, subject_sha256: null });
    expect(e[1]).toMatchObject({ ...common, holder_id: U.demo, approver_id: U.stephen, granter_id: U.stephen, rule_codes: [] });
    expect(e[2]).toMatchObject({ ...common, holder_id: U.demo, approver_id: U.demo, granter_id: null, rule_codes: ["C-11"], subject_kind: "revision", subject_id: revision, subject_sha256: SHA });
    expect(e[4]).toMatchObject({ ...common, holder_id: U.demo, approver_id: U.demo, rule_codes: ["C-10"], subject_kind: "revision", subject_id: revision, subject_sha256: SHA });
    expect(e[5]).toMatchObject({ ...common, holder_id: U.demo, approver_id: U.stephen, granter_id: U.stephen, rule_codes: [] });
    // every rule a carried entry names is a declared rule code (god.ts)
    expect(e.flatMap((x) => x.rule_codes).filter((c) => !Object.hasOwn(GOD_RULE_CODES, c))).toEqual([]);
  });
  it("each keeps its whole source row, as it reads in UTC", async () => {
    const rows = new Map<string, unknown>();
    for (const t of ["god_holders", "overrides"])
      for (const r of (await db.query<{ id: string; j: unknown }>(`select t.id, to_jsonb(t) as j from ${t} t`)).rows) rows.set(r.id, { table: t, row: r.j });
    for (const x of await carried()) expect(x.carried, String(x.seq)).toEqual(rows.get((x.carried.row as { id: string }).id));
  });
  it("its statement is marked as not recorded before SPEC v0.18, with no statement digest", async () => {
    for (const x of await carried()) expect([x.statement, x.statement_sha256]).toEqual([GOD_CARRIED_STATEMENT, null]);
    expect(MIGRATION).toContain(`'statement', '${GOD_CARRIED_STATEMENT.replace(/'/g, "''")}'`);
  });
  it("the chain verifies from the first entry, and the head is the newest carried entry", async () => {
    expect((await db.query(`select verify_god_chain(null, null) as v`)).rows).toEqual([{ v: null }]);
    const last = (await db.query<{ s: string }>(`select entry_sha256 as s from god_record where seq = 6`)).rows[0].s;
    expect((await db.query(`select seq::int as seq, entry_sha256 from god_record_head()`)).rows).toEqual([{ seq: 6, entry_sha256: last }]);
    expect((await db.query(`select verify_god_chain(6, $1) as v`, [last])).rows).toEqual([{ v: null }]);
  });
  it("each carried entry is one god_record_entry event, the core's, in the record's order", async () => {
    const ev = (await db.query(`select module, kind, subject_id, record_sha256 from module_events where kind = 'god_record_entry' order by seq`)).rows;
    expect(ev).toEqual((await db.query(`select 'core' as module, 'god_record_entry' as kind, id as subject_id, entry_sha256 as record_sha256 from god_record order by seq`)).rows);
  });
  it("no existing row is rewritten: the grants, revocations and overrides, and what the badges and counts read, are as before", async () => {
    expect(await snapshotOf()).toEqual(before);
  });
  it("the carrying function is gone once it has run: the record's one writer stays append_god_entry", async () => {
    expect((await db.query(`select count(*)::int as n from pg_proc where proname = 'carry_god_history'`)).rows).toEqual([{ n: 0 }]);
  });
});

describe("an installation with nothing to carry", () => {
  it("gets an empty record whose head is seq 0 with the zero digest", async () => {
    const empty = await openLocalAt("0145");
    try {
      await empty.exec(MIGRATION);
      expect((await empty.query(`select count(*)::int as n from god_record`)).rows).toEqual([{ n: 0 }]);
      expect((await empty.query(`select seq::int as seq, entry_sha256 from god_record_head()`)).rows).toEqual([{ seq: 0, entry_sha256: "0".repeat(64) }]);
    } finally { await empty.close(); }
  });
});
