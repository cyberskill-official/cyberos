// T-GOD02-01 deciding evidence, the record part of AC-GOD-03 (spec SPEC v0.18 §26 REQ-GOD-06, REQ-GOD-07; ADR-016 point 5,
// ADR-015 point 2; plan §6 row GOD-03; DEC-248 clauses 1 to 3; migration 0146). In the database: changing, deleting or truncating
// an entry is refused naming the rule (`[god:god_record_append_only]`), for the table's owner and for every role, the entry
// reads back unchanged and a new entry can still be added; entries are numbered from the newest with no gap and each carries the
// digest of the one before; each entry's digest is the SHA-256 of its canonical form, computed here from the form's text; each
// entry yields exactly one `god_record_entry` event, the core's, also while SDD is off; append_god_entry is the record's one
// writer and takes the GOD record's lock first, the stream's after it, both held to commit; no client role and not the service
// role writes or reads the table. The routes' refusals for S, a person holder and an agent holder come with T-GOD02-06.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { asRole, open, openLocalAt, seed, U, withRollback, withSessions, type Db } from "./db";
import { DomainError, fromPostgres } from "@/domain/errors";
import { GOD_CODES } from "@/domain/god";
import { readRecordRows, verifyChain } from "../installer/god-anchor.mjs";

const APP = join(__dirname, "..");
const snapshot = readFileSync(join(APP, "supabase/schema.snapshot.sql"), "utf8");
/** Each function of the snapshot with its final definition (the snapshot prints one per name). */
const functionBodies = new Map([...snapshot.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\([\s\S]*?\$function\$([\s\S]*?)\$function\$;/gm)].map((m) => [m[1], m[2]]));
const APPEND_ONLY = /ERR_UNPROCESSABLE: \[god:god_record_append_only\] A GOD record entry is never changed or deleted, also not by a GOD act\./;
const ZERO = "0".repeat(64);

type Entry = { seq: number; id: string; entry_kind: string; operation: string | null; holder_id: string | null; approver_id: string | null;
  prev_sha256: string; entry_sha256: string };
let db: Db;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
const head = async () => one<{ seq: number; entry_sha256: string }>(`select seq::int as seq, entry_sha256 from god_record_head()`);
const entries = (after: number) => q<Entry>(`select seq::int as seq, id, entry_kind, operation, holder_id, approver_id, prev_sha256, entry_sha256
  from god_record where seq > $1 order by seq`, [after]);
/** Append a grant-shaped entry through the one writer, as the database's own functions will. */
const append = async (holder: string, approver: string = U.stephen) => (await one<{ s: number }>(`select append_god_entry('grant',
  jsonb_build_object('operation', 'grant', 'holder_id', $1::text, 'holder_kind', 'person', 'approver_id', $2::text))::int as s`, [holder, approver])).s;

beforeAll(async () => { db = await open(); await seed(db); });
afterAll(async () => { await db.close?.(); });

describe("an entry cannot be changed or deleted, by anyone (AC-GOD-03 record part; D-066)", () => {
  it("update, delete and truncate are refused naming the rule, for the table's owner; the entry reads back unchanged", async () => {
    const seq = await append(U.demo);
    const before = await one(`select * from god_record where seq = $1`, [seq]);
    await expect(q(`update god_record set operation = 'revocation' where seq = $1`, [seq])).rejects.toThrow(APPEND_ONLY);
    await expect(q(`update god_record set entry_sha256 = $2 where seq = $1`, [seq, ZERO])).rejects.toThrow(APPEND_ONLY);
    await expect(q(`delete from god_record where seq = $1`, [seq])).rejects.toThrow(APPEND_ONLY);
    await expect(q(`truncate god_record`)).rejects.toThrow(APPEND_ONLY);
    expect(await one(`select * from god_record where seq = $1`, [seq])).toEqual(before);
    const next = await append(U.outsider);   // a new entry can still be added
    expect(next).toBe(seq + 1);
    expect(await one(`select * from god_record where seq = $1`, [seq])).toEqual(before);
  });
  it("the staging reset's setting does not open it: TRUNCATE is refused as the migration role with cyberos.staging_reset on", async () => {
    await withRollback(db, async () => {
      await db.exec(`set local cyberos.staging_reset = 'on'`);
      await expect(q(`truncate god_record`)).rejects.toThrow(APPEND_ONLY);
    });
  });
  it("the refusal reaches the application with its declared code and sentence", () => {
    const e = fromPostgres({ message: "ERR_UNPROCESSABLE: [god:god_record_append_only] A GOD record entry is never changed or deleted, also not by a GOD act." }) as DomainError;
    expect([e.code, e.reason, e.status]).toEqual(["UNPROCESSABLE", "god:god_record_append_only", 422]);
    expect(e.message).toBe(`[god:god_record_append_only] ${GOD_CODES.god_record_append_only.sentence}`);
  });
  it("the triggers never consult a set-aside function: the refusal does not depend on any act or setting", () => {
    const body = functionBodies.get("god_record_append_only")!;
    expect(body.replace(/--.*$/gm, "")).toMatch(/^\s*begin\s+raise exception 'ERR_UNPROCESSABLE: \[god:god_record_append_only\][^;]*;\s*end\s*$/);
  });
  it("one BEFORE UPDATE OR DELETE row trigger and one BEFORE TRUNCATE statement trigger, both ENABLE ALWAYS (also in replica mode)", async () => {
    const rows = await q<{ name: string; type: number; enabled: string }>(`select g.tgname as name, g.tgtype::int as type, g.tgenabled as enabled
      from pg_trigger g where g.tgrelid = 'public.god_record'::regclass and not g.tgisinternal order by g.tgname`);
    expect(rows).toEqual([
      { name: "god_record_no_change", type: 1 | 2 | 8 | 16, enabled: "A" },   // ROW, BEFORE, DELETE, UPDATE; always
      { name: "god_record_no_truncate", type: 2 | 32, enabled: "A" },         // STATEMENT, BEFORE, TRUNCATE; always
    ]);
  });
});

describe("the chain: gap-free numbers, each entry with the digest of the one before (REQ-GOD-06, REQ-GOD-07)", () => {
  it("seq follows the newest entry by one; prev_sha256 is the newest entry's digest (the zero digest before the first)", async () => {
    const h = await head();
    await append(U.demo); await append(U.outsider);
    const added = await entries(h.seq);
    expect(added.map((e) => e.seq)).toEqual([h.seq + 1, h.seq + 2]);
    expect(added[0].prev_sha256).toBe(h.seq === 0 ? ZERO : h.entry_sha256);
    expect(added[1].prev_sha256).toBe(added[0].entry_sha256);
    expect(await head()).toEqual({ seq: h.seq + 2, entry_sha256: added[1].entry_sha256 });
    const all = await q<{ n: number; lo: number; hi: number }>(`select count(*)::int as n, min(seq)::int as lo, max(seq)::int as hi from god_record`);
    expect(all[0]).toEqual({ n: h.seq + 2, lo: 1, hi: h.seq + 2 });
  });
  it("each entry's digest is the SHA-256 of its canonical form's text, computed here; the form leaves out only the digest itself", async () => {
    const seq = await append(U.demo);
    const { form, sha } = await one<{ form: string; sha: string }>(`select god_entry_canonical(g)::text as form, g.entry_sha256 as sha from god_record g where seq = $1`, [seq]);
    expect(createHash("sha256").update(form, "utf8").digest("hex")).toBe(sha);
    const cols = (await q<{ c: string }>(`select attname as c from pg_attribute where attrelid = 'public.god_record'::regclass and attnum > 0 and not attisdropped order by attnum`)).map((r) => r.c);
    expect(Object.keys(JSON.parse(form)).sort()).toEqual(cols.filter((c) => c !== "entry_sha256" && c !== "subject_project").sort());   // subject_project only with a value (0246)
  });
  it("the canonical form does not depend on the session's time zone", async () => {
    const seq = await append(U.demo);
    const forms: string[] = [];
    for (const tz of ["UTC", "Asia/Saigon", "America/Los_Angeles"]) await withRollback(db, async () => {
      await db.exec(`set local timezone to '${tz}'`);
      forms.push((await one<{ f: string }>(`select god_entry_canonical(g)::text as f from god_record g where seq = $1`, [seq])).f);
    });
    expect(new Set(forms).size).toBe(1);
    expect(forms[0]).toMatch(/"occurred_at": "[0-9-]+T[0-9:.]+\+00:00"/);
  });
  it("an entry appended in a transaction rolled back leaves no gap: the next entry takes its number", async () => {
    const h = await head();
    await withRollback(db, async () => { expect(await append(U.demo)).toBe(h.seq + 1); });
    expect((await head()).seq).toBe(h.seq);
    expect(await append(U.demo)).toBe(h.seq + 1);
  });
  it("append_god_entry sets the number, the chain, the id and the kind itself, whatever the caller passes", async () => {
    const h = await head();
    const fake = randomUUID();
    const seq = (await one<{ s: number }>(`select append_god_entry('grant', jsonb_build_object('seq', 999999, 'id', $1::text,
      'prev_sha256', $2::text, 'entry_sha256', $2::text, 'entry_kind', 'carried', 'subject_project', $1::text, 'holder_id', $3::text))::int as s`, [fake, "a".repeat(64), U.demo])).s;
    const [e] = await entries(h.seq);
    expect([seq, e.seq, e.entry_kind, e.id === fake, e.prev_sha256 === "a".repeat(64), e.entry_sha256 === "a".repeat(64)])
      .toEqual([h.seq + 1, h.seq + 1, "grant", false, false, false]);
    expect(await one(`select subject_project as p from god_record where seq = $1`, [seq])).toEqual({ p: null });   // 0246: never from the caller
    expect(await one(`select verify_god_chain(null, null) as v`)).toEqual({ v: null });
  });
  it("the database's checks refuse an entry kind or a holder kind the declaration does not list", async () => {
    await expect(q(`select append_god_entry('override', '{}'::jsonb)`)).rejects.toThrow(/god_record_entry_kind_check/);
    await expect(q(`select append_god_entry('grant', '{"holder_kind": "agent"}'::jsonb)`)).rejects.toThrow(/god_record_holder_kind_check/);
    await expect(q(`select append_god_entry('carried', '{}'::jsonb)`)).rejects.toThrow(/god_record_carried_from/);
  });
});

// AC-107 (T-GOD02-13, migration 0246; REQ-GOD-08, ADR-016 point 5): the project of the entry's subject is in the entry and in its digest
describe("the project of an entry's subject", () => {
  const project = async () => (await one<{ id: string }>(`insert into projects (name, created_by) values ('entry project', $1) returning id`, [U.stephen])).id;
  const about = async (p: string) => (await one<{ s: number }>(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person',
    'subject_kind', 'projects', 'subject_id', $2::text))::int as s`, [U.demo, p])).s;
  const form = async (seq: number) => (await one<{ f: Record<string, unknown> }>(`select god_entry_canonical(g) as f from god_record g where seq = $1`, [seq])).f;
  it("is in the canonical form only when there is one", () => withRollback(db, async () => {
    const p = await project();
    expect(await form(await about(p))).toHaveProperty("subject_project", p);
    expect(await form(await append(U.demo))).not.toHaveProperty("subject_project");
    expect(await one(`select verify_god_chain(null, null) as v`)).toEqual({ v: null });
  }));
  it("a value that somebody adds or removes breaks the chain at that entry", () => withRollback(db, async () => {
    const p = await project(); const without = await append(U.demo); const held = await about(p); await append(U.demo);
    for (const [seq, value] of [[without, p], [held, null], [held, randomUUID()]] as const) {
      await db.exec("savepoint t; alter table god_record disable trigger god_record_no_change");
      await q(`update god_record set subject_project = $2 where seq = $1`, [seq, value]);
      expect(await one(`select verify_god_chain(null, null)::int as v`)).toEqual({ v: seq });
      await db.exec("rollback to savepoint t");
    }
    expect(await one(`select verify_god_chain(null, null) as v`)).toEqual({ v: null });
  }));
  it("the export of the record gives each entry with the keys that its digest covers", () => withRollback(db, async () => {
    const p = await project(); const without = await append(U.demo); const held = await about(p);
    const file = (await one<{ r: { files: Record<string, Array<Record<string, unknown>>> } }>(`select export_god_record($1, '{"source": "none"}'::jsonb) as r`, [U.stephen])).r.files["records/god_record.json"];
    const e = (seq: number) => file.find((x) => x.seq === seq)!;
    expect(e(held)).toHaveProperty("subject_project", p); expect(e(without)).not.toHaveProperty("subject_project");
    for (const seq of [held, without]) {
      const { entry_sha256, ...rest } = e(seq);
      expect(await one(`select canonical_sha256($1::jsonb) as d`, [JSON.stringify(rest)])).toEqual({ d: entry_sha256 });
    }
  }));
  it("the migration changes no digest: each earlier entry has no value, and the chain verifies", async () => {
    const old = await openLocalAt("0245");
    try {
      await old.query(`insert into users (id, email, admitted_at) values ($1, 'earlier.synthetic@example.test', now())`, [U.demo]);
      for (let i = 0; i < 3; i++) await old.query(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.demo]);
      const digests = async () => (await old.query(`select seq, entry_sha256, god_entry_sha256(g) as again from god_record g order by seq`)).rows as Array<{ entry_sha256: string; again: string }>;
      const before = await digests();
      // the installer reads the record of a database that does not have the column yet
      expect(verifyChain(await readRecordRows({ query: (sql: string) => old.query(sql) } as never), null)).toBeNull();
      await old.exec(readFileSync(join(__dirname, "..", "supabase", "migrations", "0246_god_entry_project.sql"), "utf8"));
      expect(await digests()).toEqual(before); for (const e of before) expect(e.again).toBe(e.entry_sha256);
      expect((await old.query(`select verify_god_chain(null, null) as v, (select count(*)::int from god_record where subject_project is not null) as n`)).rows).toEqual([{ v: null, n: 0 }]);
    } finally { await old.close(); }
  }, 120_000);
});

describe("each entry yields one god_record_entry event, the core's (plan §6 rows GOD-03 and MOD-05; ADR-015 point 2)", () => {
  const top = async () => (await one<{ n: number }>(`select coalesce(max(seq), 0)::int as n from module_events`)).n;
  it("one event per entry: the core's kind, the approver as actor, the entry's id as subject and its digest", async () => {
    const from = await top(); const h = await head();
    await append(U.demo, U.stephen); await append(U.outsider, U.demo);
    const ev = await q(`select module, kind, actor_id, subject_id, record_sha256 from module_events where seq > $1 order by seq`, [from]);
    const added = await entries(h.seq);
    expect(ev).toEqual(added.map((e) => ({ module: "core", kind: "god_record_entry", actor_id: e.approver_id, subject_id: e.id, record_sha256: e.entry_sha256 })));
  });
  it("an entry with no approver names its holder as the event's actor", async () => {
    const from = await top();
    await one(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.demo]);
    expect(await q(`select actor_id from module_events where seq > $1`, [from])).toEqual([{ actor_id: U.demo }]);
  });
  it("also while SDD is off: the core is never off", async () => {
    await q(`select set_module_state('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]);
    try {
      const from = await top();
      const seq = await append(U.demo);
      const ev = await q<{ kind: string; subject_id: string }>(`select kind, subject_id from module_events where seq > $1`, [from]);
      expect(ev).toEqual([{ kind: "god_record_entry", subject_id: (await one<{ id: string }>(`select id from god_record where seq = $1`, [seq])).id }]);
    } finally { await q(`select set_module_state('sdd', 'on', $1, $2)`, [U.stephen, randomUUID()]); }
  });
});

describe("one writer, the GOD record's lock first (DEC-248 clause 3; ADR-015 point 2, ADR-016 points 3 and 5)", () => {
  it("append_god_entry is the only function that writes the record; its readers are god_record_head and verify_god_chain", () => {
    const writing = [...functionBodies].filter(([, b]) => /(insert\s+into|update|delete\s+from|truncate)\s+(public\.)?god_record\b/i.test(b)).map(([n]) => n);
    expect(writing).toEqual(["append_god_entry"]);
    const naming = [...functionBodies].filter(([, b]) => /\bgod_record\b/.test(b.replace(/--.*$/gm, ""))).map(([n]) => n).sort();
    // 0148: the act functions read it (the grant entry an unattended act cites, an act's entry) and name it as a kind no act names
    // 0149: the readers (the whole record, a project's entries, an entry's project), the export and the archive's manifest; the backups'
    // heads, their copies and the restore entries are held against the record in application code, from a plain read (v0.26.4)
    // 0157: god_delete_files names it only to keep it out of the dependents that a delete removes. god_dependents calls god_delete_files
    // god_state_gaps (T-GOD02-09): correct_god_entry reads the entry it corrects; god_entry_groups reads the corrections that cite an entry
    // god_audit_lows (T-GOD02-08, audit L-2): god_entry_chain is the one chain of the groups, which god_entry_groups and the views read
    // owner_role_by_god_act (T-GOD03-02) reads the act entries that changed an organization owner's row, for the cancel's chain;
    // handover_keeps_owner_recovery (revision v0.30, R18) reads them for the handover's keep
    // project_archive_content (T-ENT01-07) reads the entries of one project for the history of its archive
    // god_approver_chain (T-GOD02-10): the three functions of the approver of record read the entries of grants; propose_god_act calls them
    expect(naming).toEqual(["append_god_entry", "correct_god_entry", "export_god_record", "exports_god_record", "god_act_view", "god_approver_of_record", "god_delete_files", "god_entries_for_project",
      "god_entry_chain", "god_entry_groups", "god_entry_project", "god_holding_grant", "god_kind_named", "god_notice_people", "god_owner_term_start", "god_record_head", "god_record_view", "god_unattended_entries", "god_unattended_grant", "handover_keeps_owner_recovery", "ops_god_unattended",
      "owner_role_by_god_act", "project_archive_content", "verify_god_chain"]);
  });
  it("append_god_entry takes the GOD record's lock as its first statement and publishes after its insert, so the stream's lock follows", () => {
    const body = functionBodies.get("append_god_entry")!.replace(/--.*$/gm, "");
    const statements = body.slice(body.indexOf("begin") + 5).split(";").map((s) => s.trim()).filter(Boolean);
    expect(statements[0]).toBe("perform pg_advisory_xact_lock(hashtextextended('god:record', 0))");
    expect([...body.matchAll(/pg_advisory_xact_lock\(([^;]*)\);/g)].map((m) => m[1])).toEqual(["hashtextextended('god:record', 0)"]);
    expect(body.indexOf("insert into god_record")).toBeLessThan(body.indexOf("perform publish_event('core', 'god_record_entry'"));
    // besides it, the holding's writers of 0147 and the GOD act functions of 0148 (propose_god_act for an unattended act, approve_god_act) take the GOD record's lock before their first write (tests/god_grants.test.ts),
    // and use_god_act takes it in its shared form before its update (review round 8, A-L6; tests/god_acts.test.ts); 0149's record_god_restore takes it
    // before it compares the head the restore entry cites (tests/god_check.test.ts); 0237's create_direction_token takes it shared just before use_god_act does
    expect([...functionBodies].filter(([, b]) => b.includes("'god:record'")).map(([n]) => n).sort()).toEqual(["append_god_entry", "approve_god_act", "correct_god_entry", "create_direction_token", "end_admission", "grant_god", "hand_over_org_admin", "move_org_admin", "propose_god_act", "record_god_restore", "recover_owner", "retire_service_identity", "revoke_direction_token", "revoke_god", "rotate_service_credential", "set_answerable_person", "use_god_act"]);   // 0150: not pair_device, which takes it only through use_god_act (review5 low 5); god_state_gaps adds the correction, the revocation of a token and the change of an answerable person (T-GOD02-09)
  });
  it("both locks are held until the transaction ends, the GOD record's and then the stream's", async () => {
    const held = (key: string) => `select count(*)::int as n from pg_locks where locktype = 'advisory' and coalesce(pid, pg_backend_pid()) = pg_backend_pid()
      and objsubid = 1 and classid = ((hashtextextended('${key}', 0) >> 32) & 4294967295)::oid and objid = (hashtextextended('${key}', 0) & 4294967295)::oid`;
    await withRollback(db, async () => {
      expect([await one(held("god:record")), await one(held("module:events"))]).toEqual([{ n: 0 }, { n: 0 }]);
      await append(U.demo);
      expect([await one(held("god:record")), await one(held("module:events"))]).toEqual([{ n: 1 }, { n: 1 }]);
    });
  });
  it.skipIf(!process.env.STAGING_DATABASE_URL)("two concurrent writers: the second waits for the first's commit, then takes the next seq and links to its digest (review round 1, L2)", async () => {
    const h = await head();
    await withSessions(db, 2, async ([s1, s2]) => {
      await s1.query("begin"); await s2.query("begin");
      await s1.query(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.demo]);
      const second = s2.query(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.outsider]);
      for (let i = 0; i < 100; i++) {
        if ((await db.query<{ w: string | null }>(`select wait_event as w from pg_stat_activity where pid = $1`, [s2.pid])).rows[0]?.w === "advisory") break;
        await new Promise((r) => setTimeout(r, 50));
      }
      expect((await db.query<{ w: string | null }>(`select wait_event as w from pg_stat_activity where pid = $1`, [s2.pid])).rows[0].w).toBe("advisory");
      await s1.query("commit"); await second; await s2.query("commit");
    });
    const [a, b] = await entries(h.seq);
    expect([a.seq, a.holder_id, b.seq, b.holder_id]).toEqual([h.seq + 1, U.demo, h.seq + 2, U.outsider]);
    expect(b.prev_sha256).toBe(a.entry_sha256);
    expect(await one(`select verify_god_chain(null, null) as v`)).toEqual({ v: null });
  });
  it.skipIf(!process.env.STAGING_DATABASE_URL)("a writer waiting for the GOD record's lock holds no stream lock: the order is the record's first", async () => {
    await withSessions(db, 3, async ([s1, s2, s3]) => {
      await s1.query("begin"); await s2.query("begin");
      await s1.query(`select pg_advisory_xact_lock(hashtextextended('god:record', 0))`);
      const second = s2.query(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.demo]);
      for (let i = 0; i < 100; i++) {
        if ((await db.query<{ w: string | null }>(`select wait_event as w from pg_stat_activity where pid = $1`, [s2.pid])).rows[0]?.w === "advisory") break;
        await new Promise((r) => setTimeout(r, 50));
      }
      expect((await db.query<{ w: string | null }>(`select wait_event as w from pg_stat_activity where pid = $1`, [s2.pid])).rows[0].w).toBe("advisory");
      // the waiting writer has not taken the stream's lock: another session takes it at once
      expect((await s3.query<{ ok: boolean }>(`select pg_try_advisory_lock(hashtextextended('module:events', 0)) as ok`)).rows[0].ok).toBe(true);
      await s3.query(`select pg_advisory_unlock(hashtextextended('module:events', 0))`);
      await s1.query("rollback"); await second; await s2.query("rollback");
    });
  });
});

describe("no client and not the service role reaches the table; the head and the check are the service role's", () => {
  it("no privilege on the table for any client role; the service role only reads it (revision v0.26.4 reading 3); row-level security on", async () => {
    for (const role of ["anon", "authenticated", "service_role"])
      for (const priv of ["select", "insert", "update", "delete", "truncate"])
        expect((await one<{ ok: boolean }>(`select has_table_privilege($1, 'public.god_record', $2) as ok`, [role, priv])).ok, `${role} ${priv}`).toBe(role === "service_role" && priv === "select");
    expect((await one<{ rls: boolean }>(`select relrowsecurity as rls from pg_class where oid = 'public.god_record'::regclass`)).rls).toBe(true);
    await expect(asRole(db, "service_role", () => q(`update god_record set operation = 'x' where seq = 1`))).rejects.toThrow(/permission denied/);
    await expect(asRole(db, "service_role", () => q(`delete from god_record where seq = 1`))).rejects.toThrow(/permission denied/);
  });
  it("only god_record_head and verify_god_chain are the service role's; the writer, the digest and the trigger function are nobody's", async () => {
    const fns = ["append_god_entry(text, jsonb)", "god_entry_canonical(god_record)", "god_entry_sha256(god_record)", "god_record_append_only()",
      "god_record_head()", "verify_god_chain(bigint, text)"];
    for (const fn of fns) for (const role of ["anon", "authenticated", "service_role"]) {
      const ok = (await one<{ ok: boolean }>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, `public.${fn}`])).ok;
      expect(ok, `${role} ${fn}`).toBe(role === "service_role" && (fn.startsWith("god_record_head") || fn.startsWith("verify_god_chain")));
    }
    await expect(asRole(db, "service_role", () => q(`select append_god_entry('grant', '{}'::jsonb)`))).rejects.toThrow(/permission denied/);
    const h = await asRole(db, "service_role", () => q<{ seq: number }>(`select seq::int as seq from god_record_head()`));
    expect(h[0].seq).toBe((await head()).seq);
  });
});
