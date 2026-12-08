// T-GOD02-09 deciding evidence, AC-96 (revision v0.26.8, DEC-414; spec REQ-GOD-06, REQ-GOD-08; ADR-016 point 5; migration
// god_state_gaps). Only the organization owner (S) records a correction of a GOD record entry. The correction is one new entry,
// added through the one writer under the record's lock: it cites the corrected entry, names S as approver, keeps S's reason as its
// statement with the reason's digest, and carries only the corrected fields. The chain verifies after it, and the corrected entry
// reads back unchanged. A member of the entry's project reads the entry with its correction, and so does a member of the project
// of a subject the correction names. Anyone but S is refused god:not_corrector, never set aside; a field that is not one of the
// nine, not of its shape or null, a reason that is not 1 to 20000 characters and an entry that does not exist are refused, and
// nothing is added. The route and the form (src/app/api/v1/god/record/corrections, src/app/god/CorrectionForm.tsx) are checked
// in their own parts below.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { open, seed, U, withRollback, type Db } from "./db";
import { GOD_CORRECTION_FIELDS } from "@/domain/god";
import { correctionFields } from "@/domain/godActs";
import { correctionBody } from "@/app/god/CorrectionForm";
import { DomainError } from "@/domain/errors";

let db: Db;
let projectA: string;   // the corrected entry's project (the seed's: S, Demo and Pending are members)
let projectB: string;   // the project of the subject the correction names
let bee: string;        // a member of project B only
let outsider: string;   // a member of neither
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const head = async () => Number((await q<{ s: string }>(`select coalesce(max(seq), 0) as s from god_record`))[0].s);
const row = async (seq: number) => (await q<Record<string, unknown>>(`select * from god_record where seq = $1`, [seq]))[0];
const correct = (seq: number | null, reason: string, fields: unknown, actor = U.stephen) =>
  rpc("correct_god_entry", [seq, reason, JSON.stringify(fields), actor, randomUUID()]);
const seqs = async (project: string, actor: string) =>
  ((await rpc("god_entries_for_project", [project, actor])).entries as Array<{ seq: number }>).map((e) => Number(e.seq));

/** Inside the test's transaction: an expected refusal, the transaction kept usable. */
async function refused(fn: () => Promise<unknown>): Promise<string> {
  await db.exec("savepoint r");
  try { await fn(); } catch (e) { await db.exec("rollback to savepoint r"); return (e as Error).message; }
  await db.exec("release savepoint r");
  throw new Error("expected a refusal");
}

/** An entry in project A, as a carried override of that project is (god_entry_project). */
const entryInA = async () => Number((await q<{ s: string }>(`select append_god_entry('carried', jsonb_build_object('operation', 'override',
  'holder_id', $1::text, 'holder_kind', 'person', 'approver_id', $1::text, 'carried', jsonb_build_object('table', 'overrides', 'row', jsonb_build_object('project_id', $2::text)))) as s`,
  [U.stephen, projectA]))[0].s);

beforeAll(async () => {
  db = await open(); ({ project: projectA } = await seed(db));
  bee = randomUUID(); outsider = randomUUID();
  await q(`insert into users (id, email, admitted_at) values ($1, 'bee.synthetic@example.test', now()), ($2, 'outsider.synthetic@example.test', now())`, [bee, outsider]);
  projectB = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Second project', $1) returning id`, [U.stephen]))[0].id;
  await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [projectB, bee, U.stephen]);
}, 120_000);

describe("AC-96: S's correction is a new entry; the corrected entry and the chain stay as they were", () => {
  it("one entry citing the corrected one, with S as approver, the reason and its digest, and only the corrected fields", async () => {
    await withRollback(db, async () => {
      const e = await entryInA();
      const before = await row(e);
      const reason = "The subject was named wrongly: the act was on the second project.";
      const r = await correct(e, `  ${reason}  `, { subject_kind: "projects", subject_id: projectB });
      expect(r).toMatchObject({ status: "recorded", cites_seq: e, fields: ["subject_id", "subject_kind"] });
      expect(r.entry_seq).toBe(e + 1);
      expect(await row(e)).toEqual(before);   // the corrected entry does not change
      // cites_seq is bigint: node-postgres reads it as a string, PGlite as a number
      const fixed = await row(r.entry_seq);
      expect({ ...fixed, cites_seq: Number(fixed.cites_seq) }).toMatchObject({ entry_kind: "correction", cites_seq: e, approver_id: U.stephen, statement: reason,
        statement_sha256: sha(reason), subject_kind: "projects", subject_id: projectB, holder_id: null, operation: null, rule_codes: [], act_id: null,
        prev_sha256: before.entry_sha256 });
      expect((await q<{ v: unknown }>(`select verify_god_chain(null, null) as v`))[0].v).toBeNull();   // the chain verifies
      // a correction of the correction is one more entry of the same group
      const again = await correct(r.entry_seq, "The kind was right; the id is confirmed.", { holder_kind: "service" });
      expect(again).toMatchObject({ status: "recorded", cites_seq: r.entry_seq, fields: ["holder_kind"] });
      expect((await q<{ v: unknown }>(`select verify_god_chain(null, null) as v`))[0].v).toBeNull();
      expect((await q<{ seq: string; root: string }>(`select seq, root from god_entry_groups() where seq = any($1) order by seq`, [[e, r.entry_seq, again.entry_seq]]))
        .map((x) => Number(x.root))).toEqual([e, e, e]);
      // the views send the same root with each entry, and the subject each names after the corrections before it (T-GOD02-08,
      // audit L-2): the screens group by these, never by a chain of their own
      const sent = async (view: Promise<{ entries: Array<Record<string, unknown>> }>) => (await view).entries
        .filter((x) => [e, r.entry_seq, again.entry_seq].includes(Number(x.seq)))
        .map((x) => [Number(x.seq), Number(x.root_seq), x.chain_subject_kind, x.chain_subject_id]);
      const expected = [[e, e, before.subject_kind, before.subject_id], [r.entry_seq, e, "projects", projectB], [again.entry_seq, e, "projects", projectB]];
      expect(await sent(rpc("god_record_view", [U.stephen]))).toEqual(expected);
      expect(await sent(rpc("god_entries_for_project", [projectB, U.stephen]))).toEqual(expected);
    });
  });

  it("a member of the entry's project and a member of the named subject's project read the entry with its corrections; no one else", async () => {
    await withRollback(db, async () => {
      const e = await entryInA();
      expect(await seqs(projectA, U.demo)).toContain(e);
      expect(await seqs(projectB, bee)).not.toContain(e);
      // the id as typed, in capitals: stored in the form every table holds it
      const r = await correct(e, "The act was on the second project.", { subject_kind: "projects", subject_id: projectB.toUpperCase() });
      expect((await row(r.entry_seq)).subject_id).toBe(projectB);
      expect(await seqs(projectA, U.demo)).toEqual(expect.arrayContaining([e, r.entry_seq]));
      expect(await seqs(projectB, bee)).toEqual(expect.arrayContaining([e, r.entry_seq]));
      expect(await refused(() => rpc("god_entries_for_project", [projectA, bee]))).toMatch(/^ERR_NOT_FOUND: \[core:not_project_reader\]/);
      expect(await refused(() => rpc("god_entries_for_project", [projectB, outsider]))).toMatch(/^ERR_NOT_FOUND: \[core:not_project_reader\]/);
      // the record's screen offers the correction to S only
      expect(await rpc("god_record_view", [U.stephen])).toMatchObject({ can_correct: true });
      await rpc("grant_god", [bee, U.stephen, randomUUID()]);   // a holder who is not S reads the record, and does not correct it
      expect(await rpc("god_record_view", [bee])).toMatchObject({ can_correct: false });
    });
  });

  it("refused, nothing added: anyone but S, a field not of the nine or not of its shape, a null, a bad reason, an entry that does not exist", async () => {
    await withRollback(db, async () => {
      const e = await entryInA();
      const n = await head();
      const corrector = /^ERR_FORBIDDEN: \[god:not_corrector\] Only the organization owner records a correction of a GOD record entry\.$/;
      for (const who of [U.demo, bee, U.pending]) expect(await refused(() => correct(e, "reason", { operation: "x" }, who))).toMatch(corrector);
      const shape = /^ERR_UNPROCESSABLE: \[core:input_shape\]/;
      for (const fields of [{ statement: "x" }, { entry_kind: "act" }, { holder_id: null }, { holder_id: randomUUID() }, { holder_id: "not-a-uuid" },
        { holder_kind: "robot" }, { operation: "Bad Name" }, { rule_codes: [] }, { rule_codes: ["a", "a"] }, { rule_codes: "C-26" },
        { subject_kind: "Projects" }, { subject_id: "" }, { subject_sha256: "ABC" }, { before_sha256: 1 }, ["holder_kind"]])
        expect(await refused(() => correct(e, "reason", fields)), JSON.stringify(fields)).toMatch(shape);
      for (const reason of ["", "   ", "x".repeat(20001)]) expect(await refused(() => correct(e, reason, {}))).toMatch(shape);
      expect(await refused(() => correct(n + 100, "reason", { operation: "x" }))).toMatch(/^ERR_NOT_FOUND: \[core:record_missing\]/);
      expect(await refused(() => correct(null, "reason", { operation: "x" }))).toMatch(/^ERR_NOT_FOUND: \[core:record_missing\]/);
      expect(await head()).toBe(n);
    });
  });
});

describe("the route's and the form's shapes of the corrected fields (T-GOD02-09)", () => {
  it("the route takes only the nine fields, each a string, the rule codes a list of strings; the form sends only the fields filled in", () => {
    expect([...GOD_CORRECTION_FIELDS].sort()).toEqual(["before_sha256", "granter_id", "holder_id", "holder_kind", "operation", "rule_codes", "subject_id",
      "subject_kind", "subject_sha256"]);
    expect(correctionFields(undefined)).toEqual({});
    expect(correctionFields({ operation: "add_member", rule_codes: ["C-26"] })).toEqual({ operation: "add_member", rule_codes: ["C-26"] });
    for (const bad of [{ statement: "x" }, { operation: 1 }, { rule_codes: [1] }, { holder_id: null }, "x", ["operation"]])
      expect(() => correctionFields(bad), JSON.stringify(bad)).toThrow(DomainError);
    expect(correctionBody({ operation: " add_member ", rule_codes: "C-26, core:not_owner ,", subject_id: "  " }))
      .toEqual({ operation: "add_member", rule_codes: ["C-26", "core:not_owner"] });
  });
});
