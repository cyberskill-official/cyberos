// T-PLAN02-08 (plan section 3.2 "Detection and operators"; DEC-011, DEC-018; architecture section 2 "A journal table chains
// hashes of decision rows nightly"): the nightly decision-journal hash check. Migration 0090 adds `journal`, one row per decision
// row (Gate 1 and Gate 2 verdicts), each carrying the decision row's SHA-256 and a chain hash over the previous entry; the job
// (src/ops/journal.ts) recomputes every row hash and the whole chain, reports each break, alerts the operators on any break and
// then appends the decisions not yet journaled. The store here reads and writes as the service role, as the deployed job does.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, withRollback, U, type Db } from "./db";
import { ANCHOR_FORMAT, CURRENT_FORMAT, DECISION_COLUMNS, FORMATS, GENESIS, HEADS_PREFIX, KEY_COLUMNS, blobHeadStore, canonicalTime, chainHash, anchorHash, checkJournal, decisionHash, extendJournal, headIdentity, runJournalCheck,
  type DecisionRow, type JournalEntry, type JournalStore } from "@/ops/journal";
import { MemoryStore } from "./mirror-fakes";
import { alertText, type Alert, type Notifier } from "@/ops/alerts";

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
  // the columns of one row, as the supabase-js store reads them (select * limit 1); none when the table is empty
  decisionColumns: () => svc(async () => Object.keys((await db.query<{ r: object }>(`select to_jsonb(d) as r from decisions d limit 1`)).rows[0]?.r ?? {})),
  // the whole row, as PostgREST's `select=*` returns it (timestamps as ISO text, jsonb parsed), ordered by the key columns present
  decisions: () => svc(async () => {
    const cols = Object.keys((await db.query<{ r: object }>(`select to_jsonb(d) as r from decisions d limit 1`)).rows[0]?.r ?? {});
    const order = KEY_COLUMNS.filter((k) => cols.includes(k)).map((k) => `d.${k}`).join(", ");
    return (await db.query<{ r: DecisionRow }>(`select to_jsonb(d) as r from decisions d${order ? ` order by ${order}` : ""}`)).rows.map((x) => x.r);
  }),
  entries: () => svc(async () => (await db.query<JournalEntry>(`select seq::int as seq, decision_id, format, row_sha256, prev_sha256, chain_sha256, incident_ref, from_seq::int as from_seq, recorded_at::text as recorded_at from journal order by seq`)).rows),
  maintenanceOpen: () => svc(async () => (await db.query(`select 1 from maintenance_windows where ended_at is null`)).rows.length > 0),
  append: (es) => svc(async () => {
    for (const e of es) await db.query(`insert into journal (seq, decision_id, format, row_sha256, prev_sha256, chain_sha256) values ($1, $2, $3, $4, $5, $6)`,
      [e.seq, e.decision_id, e.format, e.row_sha256, e.prev_sha256, e.chain_sha256]);
  }),
};
const recorder = () => { const sent: Alert[] = []; const n: Notifier = { notify: async (a) => { sent.push(a); } }; return { sent, n }; };
/** Change a decision row behind the immutability trigger, as only the database owner could (the corruption the check exists for). */
// hosted Supabase lets the test role switch off only its own triggers, not Postgres's foreign-key ones (staging run 2026-11-02)
const TRIGGERS = process.env.STAGING_DATABASE_URL ? "user" : "all";
const tamper = (sql: string) => db.exec(`alter table decisions disable trigger decisions_immutable; ${sql}; alter table decisions enable trigger decisions_immutable;`);
/** As tamper, with every trigger off (the foreign keys' too), as the database owner can: any column can then take any value. */
const tamperAll = (sql: string) => db.exec(`alter table decisions disable trigger ${TRIGGERS}; ${sql}; alter table decisions enable trigger ${TRIGGERS};`);
/** Empty the journal behind its triggers, as only the database owner could. */
const emptyJournal = () => db.exec(`alter table journal disable trigger ${TRIGGERS}; delete from journal; alter table journal enable trigger ${TRIGGERS};`);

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
  const row: DecisionRow = { id: randomUUID(), project_id: randomUUID(), package_id: randomUUID(), revision_id: randomUUID(), gate: 2, verdict: "accept",
    subject_sha256: "a".repeat(64), actor_id: U.stephen, decided_at: "2026-10-22 01:02:03.123456+00", request_id: randomUUID(), override_id: null,
    submission_id: randomUUID(), generated_scope: { applies: true, condition: "proof", coverage_version: "c".repeat(64) }, rationale: null, team_label: null, holder_id: null };
  it("covers every column of the decision row (DECISION_COLUMNS): changing any one changes the hash", () => {
    const h = decisionHash(row);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(decisionHash({ ...row, decided_at: "2026-10-22T08:02:03.123456+07:00" })).toBe(h);   // the same instant
    const other: DecisionRow = { id: randomUUID(), project_id: randomUUID(), package_id: randomUUID(), revision_id: randomUUID(), gate: 1,
      verdict: "reject", subject_sha256: "b".repeat(64), actor_id: U.demo, decided_at: "2026-10-22 01:02:03.123457+00", request_id: randomUUID(),
      override_id: randomUUID(), submission_id: null, generated_scope: { applies: true, condition: "overridden", coverage_version: "c".repeat(64) }, rationale: "changed",
      team_label: { case: "one", counted: [U.demo], full_separation_required: false, independent_review_id: null, assessed_by: [], reviewed_by: [] },
      holder_id: randomUUID() };
    expect(Object.keys(other).sort()).toEqual([...DECISION_COLUMNS].sort());   // the loop below changes every hashed column
    for (const k of DECISION_COLUMNS) expect(decisionHash({ ...row, [k]: (other as Record<string, unknown>)[k] }), k).not.toBe(h);
    expect(chainHash(GENESIS, h)).toMatch(/^[0-9a-f]{64}$/);
    expect(chainHash(GENESIS, h)).not.toBe(chainHash(h, GENESIS));
  });
  it("hashes the canonical JSON of the row's projection on its format's columns: key order (jsonb included) and later columns do not matter; a missing column or an unknown format is refused", () => {
    const h = decisionHash(row);
    const reversed = Object.fromEntries(Object.entries(row).reverse()) as DecisionRow;
    expect(decisionHash({ ...reversed, generated_scope: { coverage_version: "c".repeat(64), condition: "proof", applies: true } })).toBe(h);
    expect(decisionHash({ ...row, gate: "2" as unknown as number })).toBe(h);   // an integer read as text by some client
    const { rationale: _drop, ...short } = row;
    expect(() => decisionHash(short as DecisionRow)).toThrow(/columns/);
    expect(decisionHash({ ...row, added_later: 1 } as DecisionRow)).toBe(h);   // a column the format does not name is not part of its hash
    expect(decisionHash(row, CURRENT_FORMAT)).toBe(h);
    expect(() => decisionHash(row, "cyberos/decision/v1")).toThrow(/format/);
  });
});

describe("the hashed columns are the table's columns", () => {
  it("the current format's columns equal the columns of public.decisions (information_schema): a new column needs a new format", async () => {
    const cols = (await db.query<{ c: string }>(`select column_name as c from information_schema.columns where table_schema = 'public' and table_name = 'decisions'`)).rows.map((r) => r.c);
    expect([...FORMATS[CURRENT_FORMAT]].sort()).toEqual(cols.sort());
    expect(DECISION_COLUMNS).toBe(FORMATS[CURRENT_FORMAT]);
    expect(Object.keys((await store.decisions())[0]).sort()).toEqual(cols.sort());   // and the store reads the whole row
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
      await db.query(`insert into journal (seq, decision_id, format, row_sha256, prev_sha256, chain_sha256) values (999, $1, 'cyberos/decision/v2', $2, $2, $2)`, [randomUUID(), "c".repeat(64)]);
      for (const sql of ["update journal set row_sha256 = repeat('d', 64) where seq = 999", "delete from journal where seq = 999", "truncate journal"]) {
        await db.exec("savepoint s");
        await expect(db.exec(sql)).rejects.toThrow(/immutable/);
        await db.exec("rollback to savepoint s");
      }
    });
  });
  it("hashes are 64 lower-case hex characters, sequence numbers start at 1 and the format is a cyberos/decision/v<n> tag", async () => {
    for (const [seq, h, f] of [[1, "X".repeat(64), "cyberos/decision/v2"], [0, "e".repeat(64), "cyberos/decision/v2"], [1, "e".repeat(63), "cyberos/decision/v2"],
      [1, "e".repeat(64), "v2"], [1, "e".repeat(64), "cyberos/decision/v0"]] as const) {
      await withRollback(db, async () => {
        await expect(db.query(`insert into journal (seq, decision_id, format, row_sha256, prev_sha256, chain_sha256) values ($1, $2, $4, $3, $3, $3)`, [seq, randomUUID(), h, f])).rejects.toThrow(/check/);
      });
    }
  });
});

describe("T-PLAN02-08: the nightly decision-journal hash check", () => {
  it("the first run journals every decision as one chain from the genesis hash; no alert, one heartbeat carrying the new head", async () => {
    const { sent, n } = recorder();
    const r = await runJournalCheck(store, n);
    expect(r).toMatchObject({ ok: true, checked: 0, appended: 2, breaks: [] });
    const es = await store.entries();
    expect(r.head).toEqual({ seq: 2, chain_sha256: es[1].chain_sha256 });
    expect(sent).toHaveLength(1);   // the heartbeat only: info, never critical
    expect(sent[0]).toMatchObject({ source: "journal-check", severity: "info",
      details: { head_seq: 2, head_chain_sha256: es[1].chain_sha256, checked: 0, appended: 2, pending: 0 } });
    expect(sent[0].summary).toMatch(/heartbeat.*head seq 2/);
    expect(es.map((e) => e.seq)).toEqual([1, 2]);
    expect(es.map((e) => e.format)).toEqual([CURRENT_FORMAT, CURRENT_FORMAT]);   // each entry names the format its row hash was made under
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
    const head = (await store.entries())[2].chain_sha256;
    // one heartbeat per run; a run with nothing new repeats the head the operator already holds (runbook section 1)
    expect(sent.map((a) => [a.severity, a.details.head_seq, a.details.head_chain_sha256])).toEqual([["info", 3, head], ["info", 3, head]]);
  });
  it("heartbeat: the text names the head seq and chain hash; with nothing journaled the head is seq 0 at the genesis hash", async () => {
    const { sent, n } = recorder();
    const empty: JournalStore = { decisionColumns: async () => [], decisions: async () => [], entries: async () => [], maintenanceOpen: async () => false, append: async () => undefined };
    expect(await runJournalCheck(empty, n, () => new Date("2026-10-22T19:00:00Z"))).toMatchObject({ ok: true, head: null });
    expect(sent).toEqual([{ source: "journal-check", severity: "info",
      summary: "heartbeat: journal verified, head seq 0; no external head store (BLOB_READ_WRITE_TOKEN unset): compare with the previous heartbeat by hand (runbook section 1)",
      details: { head_seq: 0, head_chain_sha256: GENESIS, checked: 0, appended: 0, pending: 0, anchor: "none" }, at: "2026-10-22T19:00:00.000Z" }]);
    const text = alertText(sent[0]);
    expect(text).toMatch(/^CyberOS HEARTBEAT \[info\] journal-check: heartbeat: journal verified, head seq 0; no external head store/);
    expect(text).toContain(`"head_chain_sha256":"${GENESIS}"`);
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
  for (const [col, value] of [["override_id", "gen_random_uuid()"], ["submission_id", "gen_random_uuid()"],
    ["generated_scope", `'{"applies": true, "condition": "overridden", "coverage_version": "${"c".repeat(64)}"}'::jsonb`], ["rationale", "'rewritten'"]] as const) {
    // a random override or submission id breaks a foreign key, which only a superuser can switch off: PGlite runs these two
    it.skipIf(TRIGGERS === "user" && (col === "override_id" || col === "submission_id"))(`a change to ${col} behind the trigger is reported as a break`, async () => {
      await withRollback(db, async () => {
        const [first] = await store.decisions();
        await tamperAll(`update decisions set ${col} = ${value} where id = '${first.id}'`);
        const r = await runJournalCheck(store, recorder().n);
        expect(r.breaks).toEqual([{ kind: "row_changed", seq: 1, decision_id: first.id }]);
      });
    });
  }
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
      const { sent, n } = recorder();
      await runJournalCheck(store, n);
      expect(sent).toHaveLength(1);   // still a heartbeat: the check ran; the head did not move
      expect(sent[0]).toMatchObject({ severity: "info", details: { head_seq: 3, pending: 1, skipped: "maintenance" } });
    });
  });
  it("format: an entry under a format the code does not know is a break; it is never re-hashed under another", async () => {
    const es = await store.entries(); const ds = await store.decisions();
    const r = checkJournal(es.map((e, i) => (i === 0 ? { ...e, format: "cyberos/decision/v9" } : e)), ds);
    expect(r.breaks).toEqual([{ kind: "format_unknown", seq: 1, decision_id: es[0].decision_id }]);
  });
  it("format: a decisions column unknown to the code blocks appending with one critical alert naming it; existing entries still verify", async () => {
    await withRollback(db, async () => {
      await db.exec(`alter table decisions add column audit_note text`);
      await decide("Journal column");
      const { sent, n } = recorder();
      const r = await runJournalCheck(store, n);
      expect(r).toMatchObject({ ok: false, breaks: [], appended: 0, pending: 1, unknown_columns: ["audit_note"] });
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ source: "journal-check", severity: "critical", details: { unknown_columns: ["audit_note"], format: CURRENT_FORMAT } });
      expect(sent[0].summary).toMatch(/audit_note/);
      expect((await store.entries()).length).toBe(3);
      // verification still runs: a row changed behind the trigger is still reported, under the entry's own format
      const [first] = await store.decisions();
      await tamper(`update decisions set verdict = 'reject' where id = '${first.id}'`);
      const again = await runJournalCheck(store, recorder().n);
      expect(again.breaks).toEqual([{ kind: "row_changed", seq: 1, decision_id: first.id }]);
      expect(again.unknown_columns).toEqual(["audit_note"]);
    });
  });

  it("format: a renamed decisions column does not stop the check: the entries whose format needs it are reported once as unverifiable", async () => {
    await withRollback(db, async () => {
      await decide("Journal before a rename");   // not journaled yet
      await db.exec(`alter table decisions rename column rationale to rationale_text`);
      const { sent, n } = recorder();
      const r = await runJournalCheck(store, n);
      expect(r).toMatchObject({ ok: false, breaks: [], appended: 0, pending: 1, unknown_columns: ["rationale_text"],
        unverifiable: [{ format: CURRENT_FORMAT, missing_columns: ["rationale"], entries: 3, first_seq: 1 }] });
      const gone = sent.filter((a) => /needs column/.test(a.summary));
      expect(gone).toHaveLength(1);   // one alert for the format, not one per entry
      expect(gone[0]).toMatchObject({ severity: "critical", summary: `format ${CURRENT_FORMAT} needs column rationale, which is gone: 3 journal entries from seq 1 cannot be verified (runbook section 3)` });
      const es = await store.entries();
      for (const a of sent) expect(a.details, a.summary).toMatchObject({ head_seq: 3, head_chain_sha256: es[2].chain_sha256 });   // the head, for the hand comparison
      expect((await store.entries()).length).toBe(3);   // the current format no longer matches the table: nothing appended
    });
  });
  it("format: a dropped decisions column does not stop the check; the chain and every other check still run", async () => {
    await withRollback(db, async () => {
      await db.exec(`alter table decisions drop column rationale`);
      const es = await store.entries();
      const { sent, n } = recorder();
      const r = await runJournalCheck(store, n, undefined, null);
      expect(r).toMatchObject({ ok: false, breaks: [], unverifiable: [{ format: CURRENT_FORMAT, missing_columns: ["rationale"], entries: 3 }] });
      expect(sent.map((a) => a.severity)).toEqual(["critical"]);
      // the chain itself is still verified: a forged chain hash is still a break
      const forged = es.map((e, i) => (i === 1 ? { ...e, chain_sha256: "f".repeat(64) } : e));
      expect(checkJournal(forged, await store.decisions()).breaks.map((b) => b.kind)).toEqual(["chain_mismatch", "prev_mismatch"]);
    });
  });
  it("format: entries whose format's columns all exist are still verified when another format's column is gone", () => {
    const formats = { "cyberos/decision/v1": FORMATS[CURRENT_FORMAT].filter((c) => c !== "rationale"), [CURRENT_FORMAT]: FORMATS[CURRENT_FORMAT] };
    const base = { project_id: randomUUID(), package_id: randomUUID(), revision_id: randomUUID(), gate: 1, verdict: "approve", subject_sha256: "a".repeat(64),
      actor_id: U.stephen, request_id: randomUUID(), override_id: null, submission_id: null, generated_scope: null, rationale: "kept", team_label: null, holder_id: null };
    const a: DecisionRow = { ...base, id: randomUUID(), decided_at: "2026-10-22T01:00:00Z" };
    const b: DecisionRow = { ...base, id: randomUUID(), decided_at: "2026-10-22T02:00:00Z" };
    const h1 = decisionHash(a, "cyberos/decision/v1", formats); const h2 = decisionHash(b, CURRENT_FORMAT, formats);
    const c1 = chainHash(GENESIS, h1); const c2 = chainHash(c1, h2);
    const es: JournalEntry[] = [{ seq: 1, decision_id: a.id, format: "cyberos/decision/v1", row_sha256: h1, prev_sha256: GENESIS, chain_sha256: c1 },
      { seq: 2, decision_id: b.id, format: CURRENT_FORMAT, row_sha256: h2, prev_sha256: c1, chain_sha256: c2 }];
    const drop = ({ rationale: _r, ...rest }: DecisionRow) => rest as DecisionRow;
    const r = checkJournal(es, [drop({ ...a, verdict: "reject" }), drop(b)], formats);
    expect(r.breaks).toEqual([{ kind: "row_changed", seq: 1, decision_id: a.id }]);   // v1 still verified: the tamper is found
    expect(r.unverifiable).toEqual([{ format: CURRENT_FORMAT, missing_columns: ["rationale"], entries: 1, first_seq: 2 }]);
  });

  it("every v2 column renamed or dropped: no throw, no false break; a key column (id, decided_at) stops the run with one alert (no break here), any other is reported unverifiable", async () => {
    const id = headIdentity("https://abcdefghijklmnopqrst.supabase.co");
    for (const col of FORMATS[CURRENT_FORMAT]) for (const how of ["rename", "drop"] as const) {
      await withRollback(db, async () => {
        const label = `${how} ${col}`;
        await db.exec(how === "rename" ? `alter table decisions rename column ${col} to ${col}_renamed` : `alter table decisions drop column ${col} cascade`);
        const blob = new MemoryStore(); const { sent, n } = recorder();
        const r = await runJournalCheck(store, n, undefined, blobHeadStore(blob, id));
        expect(r.breaks, label).toEqual([]);
        expect(r.ok, label).toBe(false);
        if ((KEY_COLUMNS as readonly string[]).includes(col)) {
          expect(r, label).toMatchObject({ key_columns_gone: [col], checked: 0, appended: 0 });   // N-10: no entry was verified
          expect(sent, label).toHaveLength(1);
          expect(sent[0], label).toMatchObject({ severity: "critical", details: { key_columns_gone: [col], head_seq: 3, checked: 0 } });
          expect(sent[0].summary, label).toBe(`key column ${col} of decisions is gone; the decision rows cannot be checked; restore it (runbook section 3)`);
          expect(blob.writes, label).toEqual([]);   // no head is stored by a run that did not check
        } else {
          expect(r.unverifiable, label).toEqual([{ format: CURRENT_FORMAT, missing_columns: [col], entries: 3, first_seq: 1 }]);
          const gone = sent.filter((a) => /needs column/.test(a.summary));
          expect(gone, label).toHaveLength(1);
          expect(gone[0].details, label).toMatchObject({ head_seq: 3 });
          expect(sent.filter((a) => /no journal format covers/.test(a.summary)), label).toHaveLength(how === "rename" ? 1 : 0);
        }
      });
    }
  });

  describe("the external head anchor (Blob store, journal/heads/)", () => {
    const at = (h: number) => () => new Date(Date.UTC(2026, 9, 22, h));
    const ID = headIdentity("https://abcdefghijklmnopqrst.supabase.co");
    const DIR = `${HEADS_PREFIX}${ID}/`;
    const json = (blob: MemoryStore, path: string) => JSON.parse(new TextDecoder().decode(blob.files.get(path)!.bytes));
    const name = (seq: number, t: string) => `${DIR}${String(seq).padStart(12, "0")}-${t}.json`;
    it("each clean run stores its head without overwrite; the next run verifies the chain still passes through the stored head with the highest seq", async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, ID);
      const { sent, n } = recorder();
      const first = await runJournalCheck(store, n, at(19), heads);
      expect(first).toMatchObject({ ok: true, appended: 0, previous_head: null });
      expect(blob.writes).toEqual([{ path: name(3, "2026-10-22T19-00-00-000Z"), overwrite: false }]);
      expect(json(blob, name(3, "2026-10-22T19-00-00-000Z"))).toEqual({ identity: ID, seq: 3, chain_sha256: first.head!.chain_sha256, at: "2026-10-22T19:00:00.000Z" });
      const stored = { seq: 3, chain_sha256: first.head!.chain_sha256, at: "2026-10-22T19:00:00.000Z" };
      const second = await runJournalCheck(store, n, at(20), heads);
      expect(second).toMatchObject({ ok: true, previous_head: stored });
      // no stored head while the journal is already at seq 3: the anchor restarts, which is critical (L-10); then info only
      expect(sent.map((a) => a.severity)).toEqual(["critical", "info", "info"]);
      expect(sent[0].summary).toMatch(/anchor restarted: no stored head for this database while the journal is at seq 3/);
      expect(sent[0].details).toMatchObject({ head_seq: 3, head_chain_sha256: first.head!.chain_sha256, identity_dir: DIR });
      expect(sent[1].details).toMatchObject({ anchor: "blob", previous_head: null });
      expect(sent[2].details).toMatchObject({ anchor: "blob", previous_head: stored });
      expect(sent[2].summary).toMatch(/passes through the stored head seq 3 of 2026-10-22T19:00:00.000Z/);
      expect(await heads.latest()).toEqual({ seq: 3, chain_sha256: first.head!.chain_sha256, at: "2026-10-22T20:00:00.000Z" });
    });
    it("the identity is a hash of the Supabase project, not its URL; another project is another identity", () => {
      expect(ID).toMatch(/^[0-9a-f]{16}$/);
      expect(headIdentity("https://ABCDEFGHIJKLMNOPQRST.supabase.co/")).toBe(ID);
      expect(headIdentity("https://zyxwvutsrqponmlkjihg.supabase.co")).not.toBe(ID);
      expect(() => headIdentity(undefined)).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
    });
    it("the reference is the stored head with the highest seq: a later-named seq-0 head neither disables nor freezes the check", async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, ID);
      await runJournalCheck(store, recorder().n, at(19), heads);
      await heads.record({ seq: 0, chain_sha256: GENESIS, at: "2027-01-01T00:00:00.000Z" });   // sorts last by name and time
      expect(await heads.latest()).toMatchObject({ seq: 3, at: "2026-10-22T19:00:00.000Z" });
      await withRollback(db, async () => {
        const [first] = await store.decisions();
        await tamper(`update decisions set verdict = 'reject' where id = '${first.id}'`);
        await emptyJournal();
        const r = await runJournalCheck(store, recorder().n, at(20), heads);
        expect(r.breaks).toEqual([{ kind: "head_truncated", seq: 3, decision_id: null }]);
      });
    });
    it("N-12: a head seq that does not fit the 12-digit name is refused, never written under a name the listing skips", async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, ID);
      await expect(heads.record({ seq: 1e12, chain_sha256: GENESIS, at: "2026-10-23T19:00:00.000Z" })).rejects.toThrow(/12-digit/);
      expect(blob.writes).toEqual([]);
      await heads.record({ seq: 1e12 - 1, chain_sha256: GENESIS, at: "2026-10-23T19:00:00.000Z" });
      expect(await heads.latest()).toMatchObject({ seq: 1e12 - 1 });
    });
    it("heads of another database (another identity, or a foreign identity in the body) are never the reference", async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, ID);
      await runJournalCheck(store, recorder().n, at(19), heads);
      const other = blobHeadStore(blob, headIdentity("https://zyxwvutsrqponmlkjihg.supabase.co"));
      await other.record({ seq: 99, chain_sha256: "e".repeat(64), at: "2027-01-01T00:00:00.000Z" });
      await other.record({ seq: 0, chain_sha256: GENESIS, at: "2027-01-02T00:00:00.000Z" });
      blob.files.set(name(50, "2027-01-03T00-00-00-000Z"), { contentType: "application/json",   // planted under this prefix, foreign body
        bytes: new TextEncoder().encode(JSON.stringify({ identity: "f".repeat(16), seq: 50, chain_sha256: "e".repeat(64), at: "2027-01-03T00:00:00.000Z" })) });
      expect(await heads.latest()).toMatchObject({ seq: 3 });
      expect(await runJournalCheck(store, recorder().n, at(20), heads)).toMatchObject({ ok: true, breaks: [], previous_head: { seq: 3 } });
    });
    it("a head file written without its pointer (a lost write) is still the reference: the maximum comes from the names; a stale pointer is ignored", async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, ID);
      await runJournalCheck(store, recorder().n, at(19), heads);
      const p = json(blob, name(3, "2026-10-22T19-00-00-000Z"));
      // a seq-5 head whose pointer update was lost, and a pointer file left naming seq 3
      blob.files.set(name(5, "2026-10-23T19-00-00-000Z"), { contentType: "application/json",
        bytes: new TextEncoder().encode(JSON.stringify({ ...p, seq: 5, at: "2026-10-23T19:00:00.000Z" })) });
      blob.files.set(`${DIR}latest.json`, { contentType: "application/json", bytes: new TextEncoder().encode(JSON.stringify(p)) });
      const read = vi.spyOn(blob, "read");
      expect(await heads.latest()).toMatchObject({ seq: 5, at: "2026-10-23T19:00:00.000Z" });
      expect(read).toHaveBeenCalledTimes(1);   // a name-only listing; only the chosen head's body is read
      // the journal is at seq 3: it no longer reaches the stored seq 5, and recording seq 3 again does not re-pin the reference
      const r = await runJournalCheck(store, recorder().n, at(21), heads);
      expect(r.breaks).toEqual([{ kind: "head_truncated", seq: 5, decision_id: null }]);
      await heads.record({ seq: 3, chain_sha256: p.chain_sha256, at: "2026-10-24T19:00:00.000Z" });
      expect(await heads.latest()).toMatchObject({ seq: 5 });
    });
    it("the reviewer's scenario: decision 1 rewritten, the journal emptied, a decision added: a break and a critical alert, nothing appended or stored", async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, ID);
      await runJournalCheck(store, recorder().n, at(19), heads);
      await withRollback(db, async () => {
        const [first] = await store.decisions();
        await tamper(`update decisions set verdict = 'reject' where id = '${first.id}'`);
        await emptyJournal();
        await decide("Journal after the rewrite");
        const { sent, n } = recorder();
        const r = await runJournalCheck(store, n, at(20), heads);
        expect(r.ok).toBe(false);
        expect(r.breaks).toEqual([{ kind: "head_truncated", seq: 3, decision_id: null }]);
        expect(r.appended).toBe(0);
        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({ source: "journal-check", severity: "critical" });
        expect(sent[0].details).toMatchObject({ breaks: [{ kind: "head_truncated", seq: 3 }] });
        expect(blob.writes).toHaveLength(1);   // the anchor is not moved past a break
      });
    });
    it("L-12: with a key column gone the chain links and the stored head are still checked; the alert carries the previous head", async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, ID);
      const first = await runJournalCheck(store, recorder().n, at(19), heads);
      const stored = { seq: 3, chain_sha256: first.head!.chain_sha256, at: "2026-10-22T19:00:00.000Z" };
      await withRollback(db, async () => {   // the reviewer's probe P1: decided_at renamed, the journal emptied
        await db.exec(`alter table decisions rename column decided_at to decided_on`);
        await emptyJournal();
        const { sent, n } = recorder();
        const r = await runJournalCheck(store, n, at(20), heads);
        expect(r).toMatchObject({ ok: false, key_columns_gone: ["decided_at"], breaks: [{ kind: "head_truncated", seq: 3, decision_id: null }] });
        expect(sent.map((a) => a.summary)).toEqual([expect.stringMatching(/^key column decided_at/), "1 break in the decision journal"]);
        expect(sent[0].details).toMatchObject({ head_seq: 0, previous_head: stored });
        expect(blob.writes).toHaveLength(1);
      });
      await withRollback(db, async () => {   // an entry removed from the middle: a gap and a broken link
        await db.exec(`alter table decisions rename column id to id_renamed`);
        await db.exec(`alter table journal disable trigger ${TRIGGERS}; delete from journal where seq = 2; alter table journal enable trigger ${TRIGGERS};`);
        const r = await runJournalCheck(store, recorder().n, at(20), heads);
        expect(r.breaks.map((b) => [b.kind, b.seq])).toEqual([["seq_gap", 3], ["prev_mismatch", 3]]);
      });
    });
    it("a whole chain recomputed after a rewrite no longer passes through the stored head: a break", async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, ID);
      await runJournalCheck(store, recorder().n, at(19), heads);
      await withRollback(db, async () => {
        const [first] = await store.decisions();
        await tamper(`update decisions set verdict = 'reject' where id = '${first.id}'`);
        await emptyJournal();
        await decide("Journal recomputed");
        await runJournalCheck(store, recorder().n, at(20));   // the chain recomputed without the anchor, as the owner could
        const { sent, n } = recorder();
        const r = await runJournalCheck(store, n, at(21), heads);
        expect(r.breaks.map((b) => [b.kind, b.seq])).toEqual([["head_changed", 3]]);
        expect(sent[0]).toMatchObject({ severity: "critical" });
      });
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

// T-TEAM01-03 (plan §6 row 80, journal part; ADR-013 point 6; migration 0125): decisions gains team_label, so the format
// cyberos/decision/v3 (v2's columns plus team_label) was made current; entries already written under v2 keep verifying under v2.
// T-GOD03-10 (D-083; migration 0185): decisions gains holder_id, so v4 (v3's columns plus holder_id) is current now.
describe("T-TEAM01-03: the format cyberos/decision/v3", () => {
  it("v3 is v2's columns plus team_label; v2 is kept unedited", () => {
    expect([...FORMATS["cyberos/decision/v3"]].sort()).toEqual([...FORMATS["cyberos/decision/v2"], "team_label"].sort());
    expect(FORMATS["cyberos/decision/v2"]).toHaveLength(14);
  });
  it("new verdicts are appended under the current format, and the nightly check verifies a journal holding entries of both formats", async () => {
    await withRollback(db, async () => {
      await emptyJournal();
      const ds = await store.decisions();
      expect(ds.length).toBeGreaterThanOrEqual(3);
      expect(ds.every((d) => d.team_label !== null && typeof d.team_label === "object")).toBe(true);   // Gate 1 verdicts carry a label (0125)
      // the first entry as it was written before 0125 (v2), the rest by the job (v3)
      const h1 = decisionHash(ds[0], "cyberos/decision/v2");
      const first: JournalEntry = { seq: 1, decision_id: ds[0].id, format: "cyberos/decision/v2", row_sha256: h1, prev_sha256: GENESIS, chain_sha256: chainHash(GENESIS, h1) };
      const rest = extendJournal(first, ds.slice(1));
      expect(rest.every((e) => e.format === CURRENT_FORMAT)).toBe(true);
      await store.append([first, ...rest]);
      const r = await runJournalCheck(store, recorder().n);
      expect(r).toMatchObject({ ok: true, breaks: [], checked: ds.length, appended: 0 });
      // team_label is covered from v3 on: changing it on the v2 entry's row is no break, on a later entry's row it is
      await tamper(`update decisions set team_label = null where id = '${ds[0].id}'`);
      expect((await runJournalCheck(store, recorder().n)).breaks).toEqual([]);
      await tamper(`update decisions set team_label = null where id = '${ds[1].id}'`);
      expect((await runJournalCheck(store, recorder().n)).breaks).toEqual([{ kind: "row_changed", seq: 2, decision_id: ds[1].id }]);
    });
  });
});

// T-GOD03-10 (D-083; migration 0185): a holder's verdict names S as actor_id and the holder as holder_id, so the journal hashes
// holder_id under the format cyberos/decision/v4; entries already written under v3 keep verifying under v3.
describe("T-GOD03-10: the format cyberos/decision/v4", () => {
  it("v4 is current and is v3's columns plus holder_id; v3 is kept unedited", () => {
    expect(CURRENT_FORMAT).toBe("cyberos/decision/v4");
    expect([...FORMATS["cyberos/decision/v4"]].sort()).toEqual([...FORMATS["cyberos/decision/v3"], "holder_id"].sort());
    expect(FORMATS["cyberos/decision/v3"]).toHaveLength(15);
  });
  it("holder_id is covered by v4 only: changing it on a v3 entry's row is no break, on a v4 entry's row it is", async () => {
    await withRollback(db, async () => {
      await emptyJournal();
      const ds = await store.decisions();
      expect(ds.length).toBeGreaterThanOrEqual(2);
      const h1 = decisionHash(ds[0], "cyberos/decision/v3");
      const first: JournalEntry = { seq: 1, decision_id: ds[0].id, format: "cyberos/decision/v3", row_sha256: h1, prev_sha256: GENESIS, chain_sha256: chainHash(GENESIS, h1) };
      await store.append([first, ...extendJournal(first, ds.slice(1))]);
      expect((await runJournalCheck(store, recorder().n)).breaks).toEqual([]);
      await tamperAll(`update decisions set holder_id = '${U.demo}' where id = '${ds[0].id}'`);
      expect((await runJournalCheck(store, recorder().n)).breaks).toEqual([]);
      await tamperAll(`update decisions set holder_id = '${U.demo}' where id = '${ds[1].id}'`);
      expect((await runJournalCheck(store, recorder().n)).breaks).toEqual([{ kind: "row_changed", seq: 2, decision_id: ds[1].id }]);
    });
  });
});

describe("T-PLAN02-08, revision v0.35 (DEC-540 Q1; migration 0221): a new anchor settles a break", () => {
  // the operator's session: the database owner (revision v0.37, DEC-548; T-PLAN02-10)
  const settle = async (ref: string, from: number) => (await db.query<{ r: Record<string, unknown> }>(`select settle_journal_break($1, $2) as r`, [ref, from])).rows[0].r;
  const later = (min: number) => () => new Date(Date.now() + min * 60_000);
  const lastSeq = async () => (await db.query<{ n: number }>(`select coalesce(max(seq), 0)::int as n from journal`)).rows[0].n;
  it("no role of the API runs settle_journal_break, only the database owner (T-PLAN02-10); a wrong reference or entry is refused and writes nothing", async () => {
    await runJournalCheck(store, recorder().n);
    const n = await lastSeq();
    for (const role of ["anon", "authenticated", "service_role"] as const) {
      await expect(asRole(db, role, () => db.query(`select settle_journal_break('INC-1', 0)`))).rejects.toThrow(/permission denied/);
    }
    await expect(settle("", 0)).rejects.toThrow(/\[sdd:input_shape\].*incident reference/);
    await expect(settle("INC 1", 0)).rejects.toThrow(/\[sdd:input_shape\]/);
    await expect(settle("INC-1", n + 1)).rejects.toThrow(/\[sdd:input_shape\].*starts again/);
    await expect(settle("INC-1", -1)).rejects.toThrow(/\[sdd:input_shape\]/);
    expect(await lastSeq()).toBe(n);
  });
  it("a changed decision row is a break; the anchor settles it: no critical alert, the anchor listed, the decisions since journaled from it, the difference a warning", async () => {
    await runJournalCheck(store, recorder().n);
    await withRollback(db, async () => {
      const [first] = await store.decisions();
      await tamper(`update decisions set verdict = 'reject' where id = '${first.id}'`);
      const broken = await runJournalCheck(store, recorder().n);
      expect(broken.breaks).toEqual([{ kind: "row_changed", seq: 1, decision_id: first.id }]);
      const n = await lastSeq();
      const a = await settle("INC-2026-12-23-01", n);
      expect(a).toMatchObject({ status: "anchored", seq: n + 1, from_seq: n, row_sha256: anchorHash("INC-2026-12-23-01", n) });
      const row = (await db.query(`select format, decision_id, incident_ref, from_seq::int as from_seq from journal where seq = $1`, [n + 1])).rows[0];
      expect(row).toEqual({ format: ANCHOR_FORMAT, decision_id: null, incident_ref: "INC-2026-12-23-01", from_seq: n });
      await decide("Journal after the anchor");
      const { sent, n: notifier } = recorder();
      const r = await runJournalCheck(store, notifier);
      expect(r).toMatchObject({ ok: true, breaks: [], appended: 1, head: { seq: n + 2 }, anchors: [{ seq: n + 1, incident_ref: "INC-2026-12-23-01", from_seq: n }] });
      // T-PLAN02-10: the decision that the incident changed stays visible on each run
      expect(r.warnings).toEqual([{ kind: "row_changed", seq: 1, decision_id: first.id }]);
      expect(sent.map((x) => x.severity)).toEqual(["warning", "info"]);
      expect(sent[0].summary).toBe("1 settled journal entry differs from its decision: seq 1 (runbook section 3)");
      expect(sent[1].details).toMatchObject({ anchors: [{ seq: n + 1, incident_ref: "INC-2026-12-23-01" }] });
      // the chain after the anchor is verified: a later change is a break again
      const added = (await store.entries()).at(-1)!;
      await tamper(`update decisions set rationale = 'changed' where id = '${added.decision_id}'`);
      expect((await runJournalCheck(store, recorder().n)).breaks).toEqual([{ kind: "row_changed", seq: n + 2, decision_id: added.decision_id }]);
    });
  });
  it("a restore that leaves the stored head ahead of the journal: an anchor settles it, and the heads stored after it are the reference", async () => {
    await runJournalCheck(store, recorder().n);
    await withRollback(db, async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, headIdentity("https://abcdefghijklmnopqrst.supabase.co"));
      const n = await lastSeq();
      await runJournalCheck(store, recorder().n, later(-60), heads);   // the head stored before the incident
      await db.exec(`alter table journal disable trigger ${TRIGGERS}; delete from journal where seq = ${n}; alter table journal enable trigger ${TRIGGERS};`);
      expect((await runJournalCheck(store, recorder().n, later(-30), heads)).breaks).toEqual([{ kind: "head_truncated", seq: n, decision_id: null }]);
      await settle("INC-2026-12-23-02", n - 1);
      const { sent, n: notifier } = recorder();
      const r = await runJournalCheck(store, notifier, later(1), heads);
      expect(r).toMatchObject({ ok: true, breaks: [], previous_head: null, appended: 1, anchors: [{ seq: n, from_seq: n - 1 }] });
      expect(r.anchor_restarted).toBeUndefined();
      expect(sent.map((x) => x.severity)).toEqual(["info"]);
      expect(await heads.latest(new Date(Date.now()).toISOString())).toMatchObject({ seq: n + 1 });
      // the next run checks against the head stored after the anchor
      expect(await runJournalCheck(store, recorder().n, later(2), heads)).toMatchObject({ ok: true, previous_head: { seq: n + 1 } });
    });
  });
  it("review 1b L-2: service_role cannot insert an anchor directly; settle_journal_break still writes one", async () => {
    await runJournalCheck(store, recorder().n);
    const n = await lastSeq();
    const last = (await store.entries()).at(-1)!;
    const row = anchorHash("INC-5", n);
    await expect(svc(() => db.query(`insert into journal (seq, decision_id, format, row_sha256, prev_sha256, chain_sha256, incident_ref, from_seq) values ($1, null, $2, $3, $4, $5, 'INC-5', $6)`,
      [n + 1, ANCHOR_FORMAT, row, last.chain_sha256, chainHash(last.chain_sha256, row), n]))).rejects.toThrow(/\[sdd:invariant\].*only the database owner writes an anchor/);
    expect(await lastSeq()).toBe(n);
    await withRollback(db, async () => { expect(await settle("INC-5", n)).toMatchObject({ status: "anchored", seq: n + 1 }); });
  });
  it("the entries up to from_seq are verified, the ones between it and its anchor are settled; the heartbeat gives their number (review 1b L-3; T-PLAN02-10)", async () => {
    await runJournalCheck(store, recorder().n);
    await withRollback(db, async () => {
      const n = await lastSeq();
      expect(n).toBeGreaterThanOrEqual(2);
      await settle("INC-6", n - 1);   // the last entry is between from_seq and the anchor
      await decide("Journal after anchor six");
      const { sent, n: notifier } = recorder();
      const r = await runJournalCheck(store, notifier);
      expect(r).toMatchObject({ ok: true, checked: n, settled: 1, appended: 1 });   // n - 1 entries and the anchor
      expect(sent[0].summary).toMatch(new RegExp(`^heartbeat: journal verified with 1 anchor \\(1 settled entry, compared with the decisions only\\), head seq ${n + 2}`));
      expect(sent[0].details).toMatchObject({ checked: n, settled: 1 });
    });
  });
  it("review 1b M-3: an anchor does not hide lost heads: with entries after it and no head stored since it, the anchor restarts (lost heads, restore)", async () => {
    await runJournalCheck(store, recorder().n);
    await withRollback(db, async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, headIdentity("https://abcdefghijklmnopqrst.supabase.co"));
      const n = await lastSeq();
      await settle("INC-7", n);
      await runJournalCheck(store, recorder().n, later(1), heads);   // stores a head after the anchor
      await decide("Journal after anchor seven");
      expect(await runJournalCheck(store, recorder().n, later(2), heads)).toMatchObject({ ok: true, appended: 1, previous_head: { seq: n + 1 } });
      // the stored heads are lost: the same identity, an empty store
      const lost = blobHeadStore(new MemoryStore(), headIdentity("https://abcdefghijklmnopqrst.supabase.co"));
      const a = recorder();
      const r = await runJournalCheck(store, a.n, later(3), lost);
      expect(r).toMatchObject({ anchor_restarted: true, previous_head: null, anchors: [{ seq: n + 1 }] });
      expect(a.sent.find((x) => x.severity === "critical")?.summary).toMatch(new RegExp(`anchor restarted: no stored head for this database while the journal is at seq ${n + 2}`));
      // review 2 L-1: the heartbeat says that the head is the first one stored since the anchor
      expect(a.sent.find((x) => x.summary.startsWith("heartbeat:"))?.summary).toMatch(/; first stored head since the anchor$/);
      // a restore to a new project: a new identity in the same store has no head
      const restored = blobHeadStore(blob, headIdentity("https://zyxwvutsrqponmlkjihg.supabase.co"));
      expect(await runJournalCheck(store, recorder().n, later(4), restored)).toMatchObject({ anchor_restarted: true, previous_head: null });
    });
  });
  it("an anchor that does not hold is a break: its link must be the stored chain hash of its from_seq entry", () => {
    const e1 = { seq: 1, decision_id: "d1", format: CURRENT_FORMAT, row_sha256: "a".repeat(64), prev_sha256: GENESIS, chain_sha256: chainHash(GENESIS, "a".repeat(64)) };
    const row = anchorHash("INC-3", 1);
    const good = { seq: 2, decision_id: null, format: ANCHOR_FORMAT, row_sha256: row, prev_sha256: e1.chain_sha256, chain_sha256: chainHash(e1.chain_sha256, row), incident_ref: "INC-3", from_seq: 1 };
    // e1 is before the anchor: its decision that is gone is a warning, no break (T-PLAN02-10)
    expect(checkJournal([e1, good], [])).toMatchObject({ breaks: [], warnings: [{ kind: "row_missing", seq: 1, decision_id: "d1" }] });
    const wrongLink = { ...good, prev_sha256: GENESIS, chain_sha256: chainHash(GENESIS, row) };
    expect(checkJournal([e1, wrongLink], []).breaks.map((b) => b.kind)).toEqual(["prev_mismatch"]);
    const wrongRef = { ...good, incident_ref: "INC-4" };
    expect(checkJournal([e1, wrongRef], []).breaks.map((b) => b.kind)).toEqual(["row_changed"]);
  });
});

describe("T-PLAN02-10 (revision v0.37, DEC-548): what a settle leaves under check, and who may settle", () => {
  const settle = async (ref: string, from: number) => { await db.query(`select settle_journal_break($1, $2)`, [ref, from]); };
  const count = async () => (await db.query<{ n: number }>(`select count(*)::int as n from journal`)).rows[0].n;
  it("after a settle of a healthy journal, a changed old decision gives a warning on each run that names its entry, and stops nothing", async () => {
    await runJournalCheck(store, recorder().n);
    await withRollback(db, async () => {
      await settle("INC-20", 0);
      const old = (await store.entries())[1];
      expect((await runJournalCheck(store, recorder().n)).warnings).toBeUndefined();
      await tamper(`update decisions set rationale = 'changed after the settle' where id = '${old.decision_id}'`);
      for (let night = 0; night < 2; night++) {
        const { sent, n } = recorder();
        const r = await runJournalCheck(store, n);
        expect(r).toMatchObject({ ok: true, breaks: [], warnings: [{ kind: "row_changed", seq: old.seq, decision_id: old.decision_id }] });
        expect(sent.map((x) => x.severity)).toEqual(["warning", "info"]);
        expect(sent[0].details).toMatchObject({ warnings: [{ seq: old.seq, decision_id: old.decision_id }] });
      }
    });
  });
  it("a restore from a logical export that an anchor settles gives no warning", async () => {
    await runJournalCheck(store, recorder().n);
    await withRollback(db, async () => {
      const blob = new MemoryStore(); const heads = blobHeadStore(blob, headIdentity("https://abcdefghijklmnopqrst.supabase.co"));
      const at = (min: number) => () => new Date(Date.now() + min * 60_000);
      // the export holds the decisions and the journal of now; one more decision and its entry come after it, with a stored head
      const exported = await store.entries();
      await decide("Decided after the export");
      await runJournalCheck(store, recorder().n, at(-60), heads);
      const lost = (await store.entries()).filter((e) => e.seq > exported.length);
      expect(lost).toHaveLength(1);
      // the restore brings back what the export held: the later entry and its decision are gone
      await db.exec(`alter table journal disable trigger ${TRIGGERS}; delete from journal where seq > ${exported.length}; alter table journal enable trigger ${TRIGGERS};`);
      const restored: JournalStore = { ...store, decisions: async () => (await store.decisions()).filter((d) => d.id !== lost[0].decision_id) };
      expect((await runJournalCheck(restored, recorder().n, at(-30), heads)).breaks.map((b) => b.kind)).toEqual(["head_truncated"]);
      await settle("INC-21", exported.length);
      const { sent, n } = recorder();
      const r = await runJournalCheck(restored, n, at(1), heads);
      expect(r).toMatchObject({ ok: true, breaks: [], settled: 0 });
      expect(r.warnings).toBeUndefined();
      expect(sent.map((x) => x.severity)).toEqual(["info"]);
    });
  });
  it("an anchor written with the server's key is refused, also inside a function that runs as its owner; the owner's session writes one", async () => {
    await runJournalCheck(store, recorder().n);
    await withRollback(db, async () => {
      await db.exec(`create function anchor_probe() returns jsonb language sql security definer set search_path = public as 'select settle_journal_break(''INC-22'', 0)';
        grant execute on function anchor_probe() to service_role;`);
      await expect(svc(() => db.query(`select anchor_probe()`))).rejects.toThrow(/\[sdd:invariant\].*only the database owner writes an anchor/);
    });
    await withRollback(db, async () => { const n = await count(); await settle("INC-23", 0); expect(await count()).toBe(n + 1); });
    // the maintenance guard is still its first act (ADR-014)
    await withRollback(db, async () => {
      await rpc("set_maintenance", [true, "drill", U.stephen, randomUUID()]);
      await expect(settle("INC-24", 0)).rejects.toThrow(/ERR_MAINTENANCE/);
    });
  });

  /** A chain of `kinds`: a decision entry, or an anchor that starts again from an entry. Each hash holds. */
  const chain = (kinds: Array<"d" | { from: number }>): JournalEntry[] => {
    const out: JournalEntry[] = [];
    for (const k of kinds) {
      const seq = out.length + 1;
      const row = k === "d" ? "a".repeat(64) : anchorHash(`INC-${seq}`, k.from);
      const prev = k === "d" ? out.at(-1)?.chain_sha256 ?? GENESIS : k.from === 0 ? GENESIS : out[k.from - 1].chain_sha256;
      out.push({ seq, decision_id: k === "d" ? `d${seq}` : null, format: k === "d" ? CURRENT_FORMAT : ANCHOR_FORMAT, row_sha256: row, prev_sha256: prev, chain_sha256: chainHash(prev, row),
        ...(k === "d" ? {} : { incident_ref: `INC-${seq}`, from_seq: k.from }) });
    }
    return out;
  };
  const chainBreaks = (es: JournalEntry[]) => checkJournal(es, []).breaks.filter((b) => b.kind !== "row_missing").map((b) => `${b.kind} ${b.seq}`);
  // entries 1 to 3, an anchor at 4 from 2, entries 5 to 7, an anchor at 8 from 6, entry 9
  const two = () => chain(["d", "d", "d", { from: 2 }, "d", "d", "d", { from: 6 }, "d"]);
  it("each part between anchors is verified: a changed chain hash in a part is a break, in a settled entry it is none", () => {
    expect(chainBreaks(two())).toEqual([]);
    expect(checkJournal(two(), []).verified).toBe(7);   // 1, 2, 4, 5, 6, 8, 9; settled: 3 and 7
    const changed = (seq: number) => two().map((e) => (e.seq === seq ? { ...e, chain_sha256: "f".repeat(64) } : e));
    expect(chainBreaks(changed(1))).toEqual(["chain_mismatch 1", "prev_mismatch 2"]);           // from the genesis hash to from_seq 2
    expect(chainBreaks(changed(3))).toEqual([]);                                                 // settled
    expect(chainBreaks(changed(4))).toEqual(["chain_mismatch 4", "prev_mismatch 5"]);           // the older anchor
    expect(chainBreaks(changed(5))).toEqual(["chain_mismatch 5", "prev_mismatch 6"]);           // from the older anchor to from_seq 6
    expect(chainBreaks(changed(7))).toEqual([]);                                                 // settled
    expect(chainBreaks(changed(9))).toEqual(["chain_mismatch 9"]);
    expect(chainBreaks(two().filter((e) => e.seq !== 5))).toEqual(["seq_gap 6", "prev_mismatch 6"]);
  });
  it("an anchor that starts again before the older anchor leaves the older anchor's part empty", () => {
    const es = chain(["d", "d", { from: 2 }, "d", { from: 1 }, "d"]);
    expect(chainBreaks(es)).toEqual([]);
    expect(chainBreaks(es.map((e) => (e.seq === 3 ? { ...e, chain_sha256: "f".repeat(64) } : e)))).toEqual([]);
  });
});
