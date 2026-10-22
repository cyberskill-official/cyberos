// T-PLAN02-08 (plan section 3.2 "Detection and operators"; DEC-011, DEC-018; architecture section 2 "A journal table chains
// hashes of decision rows nightly"): the nightly decision-journal hash check. Migration 0090 adds `journal`, one row per decision
// row (Gate 1 and Gate 2 verdicts), each carrying the decision row's SHA-256 and a chain hash over the previous entry; the job
// (src/ops/journal.ts) recomputes every row hash and the whole chain, reports each break, alerts the operators on any break and
// then appends the decisions not yet journaled. The store here reads and writes as the service role, as the deployed job does.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, withRollback, U, type Db } from "./db";
import { GENESIS, canonicalTime, chainHash, checkJournal, decisionHash, runJournalCheck, type DecisionRow, type JournalEntry, type JournalStore } from "@/ops/journal";
import type { Alert, Notifier } from "@/ops/alerts";

let db: Db; let project: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the tests read its documented fields
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
/** One approved package: one Gate 1 decision row. */
async function decide(title: string) {
  const pkg = (await rpc("create_package", [project, title, U.stephen, randomUUID()])).package_id;
  const content = JSON.stringify({ spec_set: { title, text: "t" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" },
    tasks: [{ id: "T-1", title }], criteria: [{ id: "AC-1", text: "c", check: "journal.test" }] });
  const rev = await rpc("create_revision", [pkg, null, content, U.demo, randomUUID()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
}
const svc = <T>(fn: () => Promise<T>) => asRole(db, "service_role", fn);
/** The job's store over PGlite, as the service role (the deployed store is supabase-js with the service-role key). */
const store: JournalStore = {
  decisions: () => svc(async () => (await db.query<DecisionRow>(`select id, project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id,
      decided_at::text as decided_at, request_id from decisions order by decided_at, id`)).rows),
  entries: () => svc(async () => (await db.query<JournalEntry>(`select seq::int as seq, decision_id, row_sha256, prev_sha256, chain_sha256 from journal order by seq`)).rows),
  maintenanceOpen: () => svc(async () => (await db.query(`select 1 from maintenance_windows where ended_at is null`)).rows.length > 0),
  append: (es) => svc(async () => {
    for (const e of es) await db.query(`insert into journal (seq, decision_id, row_sha256, prev_sha256, chain_sha256) values ($1, $2, $3, $4, $5)`,
      [e.seq, e.decision_id, e.row_sha256, e.prev_sha256, e.chain_sha256]);
  }),
};
const recorder = () => { const sent: Alert[] = []; const n: Notifier = { notify: async (a) => { sent.push(a); } }; return { sent, n }; };
/** Change a decision row behind the immutability trigger, as only the database owner could (the corruption the check exists for). */
const tamper = (sql: string) => db.exec(`alter table decisions disable trigger decisions_immutable; ${sql}; alter table decisions enable trigger decisions_immutable;`);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await decide("Journal one"); await decide("Journal two");
});

describe("the canonical decision hash", () => {
  it("normalizes Postgres and PostgREST timestamp texts to one UTC form with microseconds", () => {
    expect(canonicalTime("2026-10-22 01:02:03.1234+00")).toBe("2026-10-22T01:02:03.123400Z");
    expect(canonicalTime("2026-10-22T08:02:03.123456+07:00")).toBe("2026-10-22T01:02:03.123456Z");
    expect(canonicalTime("2026-10-22T01:02:03Z")).toBe("2026-10-22T01:02:03.000000Z");
    expect(() => canonicalTime("yesterday")).toThrow(/timestamp/);
  });
  it("covers every column of the decision row: changing any one changes the hash", () => {
    const row: DecisionRow = { id: randomUUID(), project_id: randomUUID(), package_id: randomUUID(), revision_id: randomUUID(), gate: 1, verdict: "approve",
      subject_sha256: "a".repeat(64), actor_id: U.stephen, decided_at: "2026-10-22 01:02:03.123456+00", request_id: randomUUID() };
    const h = decisionHash(row);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(decisionHash({ ...row, decided_at: "2026-10-22T08:02:03.123456+07:00" })).toBe(h);   // the same instant
    for (const [k, v] of Object.entries({ id: randomUUID(), project_id: randomUUID(), package_id: randomUUID(), revision_id: randomUUID(), gate: 2,
      verdict: "reject", subject_sha256: "b".repeat(64), actor_id: U.demo, decided_at: "2026-10-22 01:02:03.123457+00", request_id: randomUUID() }))
      expect(decisionHash({ ...row, [k]: v } as DecisionRow), k).not.toBe(h);
    expect(chainHash(GENESIS, h)).toMatch(/^[0-9a-f]{64}$/);
    expect(chainHash(GENESIS, h)).not.toBe(chainHash(h, GENESIS));
  });
});

describe("migration 0090: the journal table", () => {
  it("the service role reads and appends; it never updates, deletes or truncates; anon and authenticated hold nothing", async () => {
    const r = await db.query<{ role: string; priv: string; held: boolean }>(`
      select r.role, p.priv, has_table_privilege(r.role, 'public.journal', p.priv) as held
      from unnest(array['anon', 'authenticated', 'service_role']) r(role), unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p(priv)`);
    const held = r.rows.filter((x) => x.held).map((x) => `${x.role}:${x.priv}`).sort();
    expect(held).toEqual(["service_role:INSERT", "service_role:SELECT"]);
    expect((await db.query<{ rls: boolean }>(`select relrowsecurity as rls from pg_class where oid = 'public.journal'::regclass`)).rows[0].rls).toBe(true);
  });
  it("rows are immutable whatever the role (UPDATE, DELETE and TRUNCATE refused, owner included)", async () => {
    await withRollback(db, async () => {
      await db.query(`insert into journal (seq, decision_id, row_sha256, prev_sha256, chain_sha256) values (999, $1, $2, $2, $2)`, [randomUUID(), "c".repeat(64)]);
      for (const sql of ["update journal set row_sha256 = repeat('d', 64) where seq = 999", "delete from journal where seq = 999", "truncate journal"]) {
        await db.exec("savepoint s");
        await expect(db.exec(sql)).rejects.toThrow(/immutable/);
        await db.exec("rollback to savepoint s");
      }
    });
  });
  it("hashes are 64 lower-case hex characters and sequence numbers start at 1", async () => {
    for (const [seq, h] of [[1, "X".repeat(64)], [0, "e".repeat(64)], [1, "e".repeat(63)]] as const) {
      await withRollback(db, async () => {
        await expect(db.query(`insert into journal (seq, decision_id, row_sha256, prev_sha256, chain_sha256) values ($1, $2, $3, $3, $3)`, [seq, randomUUID(), h])).rejects.toThrow(/check/);
      });
    }
  });
});

describe("T-PLAN02-08: the nightly decision-journal hash check", () => {
  it("the first run journals every decision as one chain from the genesis hash and alerts nobody", async () => {
    const { sent, n } = recorder();
    const r = await runJournalCheck(store, n);
    expect(r).toMatchObject({ ok: true, checked: 0, appended: 2, breaks: [] });
    expect(sent).toEqual([]);
    const es = await store.entries();
    expect(es.map((e) => e.seq)).toEqual([1, 2]);
    expect(es[0].prev_sha256).toBe(GENESIS);
    expect(es[1].prev_sha256).toBe(es[0].chain_sha256);
    const ds = await store.decisions();
    expect(es.map((e) => e.decision_id)).toEqual(ds.map((d) => d.id));
    expect(es[0].row_sha256).toBe(decisionHash(ds[0]));
    expect(es[1].chain_sha256).toBe(chainHash(es[0].chain_sha256, es[1].row_sha256));
  });
  it("a later run verifies the chain and appends only the new decisions", async () => {
    await decide("Journal three");
    const { sent, n } = recorder();
    expect(await runJournalCheck(store, n)).toMatchObject({ ok: true, checked: 2, appended: 1, breaks: [] });
    expect(await runJournalCheck(store, n)).toMatchObject({ ok: true, checked: 3, appended: 0, breaks: [] });
    expect(sent).toEqual([]);
  });

  it("alert test: a decision row changed behind the trigger is reported as a break and alerts the operators; nothing is appended", async () => {
    await withRollback(db, async () => {
      const [first] = await store.decisions();
      await tamper(`update decisions set verdict = 'reject' where id = '${first.id}'`);
      await decide("Journal four");
      const { sent, n } = recorder();
      const r = await runJournalCheck(store, n);
      expect(r.ok).toBe(false);
      expect(r.breaks).toEqual([{ kind: "row_changed", seq: 1, decision_id: first.id }]);
      expect(r.appended).toBe(0);   // the chain is not extended past a break
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ source: "journal-check", severity: "critical" });
      expect(sent[0].summary).toMatch(/1 break/);
      expect(sent[0].details).toMatchObject({ breaks: [{ kind: "row_changed", seq: 1, decision_id: first.id }] });
      expect((await store.entries()).length).toBe(3);
    });
  });
  it("a deleted decision row is reported as missing", async () => {
    await withRollback(db, async () => {
      const [, second] = await store.decisions();
      await tamper(`delete from decisions where id = '${second.id}'`);
      const r = await runJournalCheck(store, recorder().n);
      expect(r.breaks).toEqual([{ kind: "row_missing", seq: 2, decision_id: second.id }]);
    });
  });
  it("checkJournal: a rewritten chain hash, a wrong previous hash and a sequence gap are each a break", async () => {
    const es = await store.entries(); const ds = await store.decisions();
    expect(checkJournal(es, ds).breaks).toEqual([]);
    const forged = es.map((e, i) => (i === 1 ? { ...e, chain_sha256: "f".repeat(64) } : e));
    expect(checkJournal(forged, ds).breaks.map((b) => [b.kind, b.seq])).toEqual([["chain_mismatch", 2], ["prev_mismatch", 3]]);
    expect(checkJournal([es[0], es[2]], ds).breaks.map((b) => [b.kind, b.seq])).toEqual([["seq_gap", 3], ["prev_mismatch", 3]]);
    expect(checkJournal(es.map((e, i) => (i === 0 ? { ...e, prev_sha256: "0".repeat(63) + "1" } : e)), ds).breaks.map((b) => b.kind)).toContain("prev_mismatch");
  });
  it("while recovery is in progress (maintenance window) the check still runs but nothing is appended", async () => {
    await withRollback(db, async () => {
      await decide("Journal five");
      await rpc("set_maintenance", [true, "drill", U.stephen, randomUUID()]);
      const r = await runJournalCheck(store, recorder().n);
      expect(r).toMatchObject({ ok: true, checked: 3, appended: 0, pending: 1, skipped: "maintenance" });
    });
  });
  it("a run that cannot read the database alerts as a failed run and rethrows", async () => {
    const { sent, n } = recorder();
    const broken: JournalStore = { ...store, entries: async () => { throw new Error("connection refused"); } };
    await expect(runJournalCheck(broken, n)).rejects.toThrow(/connection refused/);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ source: "journal-check", severity: "critical" });
    expect(sent[0].summary).toMatch(/could not run/);
  });
});
