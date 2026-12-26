// T-MOD01-05 deciding evidence, plan §6 row MOD-05, the publication part (spec §24 REQ-MOD-04, REQ-MOD-07, REQ-MOD-08,
// AC-MOD-05; ADR-015 points 1, 2 and 4; DEC-248 clauses 1 to 3; migration 0145). The database's event kinds and module ids equal
// the declaration (app/src/domain/modules.ts) and the publishing trigger sits on exactly the record kinds the event kinds name;
// for every event kind SDD and the core declare, the act yields exactly one event with module, kind, time, actor, subject and
// digest, and an insert or update that is not the declared change yields none; the digest is the record's stored digest or the
// SHA-256 of its canonical form, whatever the session's time zone; seq has no gap and is commit order under two concurrent writers
// (remote mode; on PGlite, the lock that makes it so); the stream refuses change and deletion; while SDD is off nothing of SDD is
// published, a core writer's change included, and switching on replays nothing; only publish_event writes the stream, under its
// one lock and no other; no client role and no route reaches it; after the suite a scan of the stream finds no value of a record's
// text fields and no seeded secret. The reader part is tests/module_events_reader.test.ts. `god_record_entry` is checked under
// plan §6 row GOD-03 (T-GOD02-01).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { asRole, open, openLocalAt, seed, U, withRollback, withSessions, type Db } from "./db";
import { teamFixtures } from "./team-fixtures";
import { MODULES, type EventSource } from "@/domain/modules";

const APP = join(__dirname, "..");
const snapshot = readFileSync(join(APP, "supabase/schema.snapshot.sql"), "utf8");
/** Each function of the snapshot with its final definition (the snapshot prints one per name). */
const functionBodies = new Map([...snapshot.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\([\s\S]*?\$function\$([\s\S]*?)\$function\$;/gm)].map((m) => [m[1], m[2]]));
const declared = MODULES.flatMap((m) => m.eventKinds.map((e) => ({ module: m.id, kind: e.kind, source: e.source })))
  .sort((a, b) => `${a.module}/${a.kind}`.localeCompare(`${b.module}/${b.kind}`));
const recordSources = declared.flatMap((d) => ("recordKind" in d.source ? [{ kind: d.kind, source: d.source as Extract<EventSource, { recordKind: string }> }] : []));
const publishingKinds = [...new Set(recordSources.map((d) => d.source.recordKind))].sort();
const SECRET = `sk-synthetic-${"z".repeat(40)}`;   // low-entropy, seeded into a record's text (LSN-029)
const MARK = "content-marker-zz";

type Ev = { seq: number; module: string; kind: string; at: boolean; actor_id: string | null; subject_id: string; record_sha256: string };
let db: Db; let project: string;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
const rid = () => randomUUID();
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a transition function's jsonb answer; the tests read its documented fields
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await one<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).r;
const top = async () => (await one<{ n: number }>(`select coalesce(max(seq), 0)::int as n from module_events`)).n;
const since = (n: number) => q<Ev>(`select seq::int as seq, module, kind, occurred_at is not null as at, actor_id, subject_id, record_sha256
  from module_events where seq > $1 order by seq`, [n]);
/** The events an act appends. */
async function act(fn: () => Promise<unknown>): Promise<Ev[]> { const from = await top(); await fn(); return since(from); }
/** The SHA-256 of a row's canonical form (the row as jsonb, read in UTC), computed here from the row's text, not by the database's digest. */
async function canon(table: string, id: string): Promise<string> {
  let text = "";
  await withRollback(db, async () => {
    await db.exec(`set local timezone to 'UTC'`);
    text = (await one<{ j: string }>(`select to_jsonb(t)::text as j from public."${table}" t where id = $1`, [id])).j;
  });
  return createHash("sha256").update(text, "utf8").digest("hex");
}
const covered = new Set<string>();
type Want = { kind: string; actor: string | null; subject: string; sha?: string; table?: string };
/** Exactly these events, in this order, each with its module, kind, time, actor, subject and digest. */
async function expectEvents(events: Ev[], want: Want[]) {
  expect(events.map((e) => [e.module, e.kind, e.actor_id, e.subject_id, e.at])).toEqual(want.map((w) => [moduleOf(w.kind), w.kind, w.actor, w.subject, true]));
  for (const [i, w] of want.entries()) {
    const src = declared.find((d) => d.kind === w.kind)!.source;
    const sha = w.sha ?? await canon(w.table ?? ("recordKind" in src ? src.recordKind : ""), w.subject);
    expect(events[i].record_sha256, w.kind).toBe(sha);
    covered.add(w.kind);
  }
}
const moduleOf = (kind: string) => declared.find((d) => d.kind === kind)!.module;
const idOf = async (sql: string, p: unknown[]) => (await one<{ id: string }>(sql, p)).id;
const membership = (user: string) => idOf(`select id from memberships where project_id = $1 and user_id = $2 order by created_at desc limit 1`, [project, user]);

const ONCE = /ended_by is set only with the end it names/;
const R = "00000000-0000-4000-8000-0000000000e1";   // the evidence reviewer
const L = "00000000-0000-4000-8000-0000000000e2";   // a member who leaves while SDD is off
beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await q(`insert into users (id, email, admitted_at) values ($1, 'events.reviewer.synthetic@example.test', now()), ($2, 'events.leaver.synthetic@example.test', now())`, [R, L]);
});
afterAll(async () => { await db.close?.(); });

describe("the database's publication equals the declaration (DEC-248 clause 1; ADR-015 points 1 and 2)", () => {
  it("module_event_kinds() lists every declared event kind once, with its module and its source as the file writes it", async () => {
    expect(await q(`select module, kind, source from module_event_kinds() order by module || '/' || kind collate "C"`)).toEqual(declared);
    expect(declared.filter((d) => d.kind === "god_record_entry")).toEqual([{ module: "core", kind: "god_record_entry", source: { fn: "append_god_entry" } }]);   // T-GOD02-01
  });
  it("the stream's module check lists exactly the declared module ids; its columns hold no content", async () => {
    const def = (await one<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'module_events_module_check'`)).d;
    expect([...def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort()).toEqual(MODULES.map((m) => m.id).sort());
    expect((await q<{ c: string; t: string }>(`select attname as c, format_type(atttypid, atttypmod) as t from pg_attribute
        where attrelid = 'public.module_events'::regclass and attnum > 0 and not attisdropped order by attnum`)).map((r) => `${r.c} ${r.t}`))
      .toEqual(["seq bigint", "module text", "kind text", "occurred_at timestamp with time zone", "actor_id uuid", "subject_id uuid", "record_sha256 text"]);
  });
  it("one AFTER INSERT OR UPDATE row trigger on each record kind an event kind names, and on no other table", async () => {
    const rows = await q<{ t: string; name: string; type: number; deferrable: boolean }>(`select c.relname as t, g.tgname as name, g.tgtype::int as type,
        g.tgdeferrable as deferrable from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_proc p on p.oid = g.tgfoid
       where p.proname = 'module_event_trigger' order by c.relname`);
    expect(rows.map((r) => r.t)).toEqual(publishingKinds);
    for (const r of rows) expect([r.name, r.type, r.deferrable], r.t).toEqual([`${r.t}_publish`, 1 | 4 | 16, false]);   // ROW, INSERT, UPDATE; AFTER
  });
  it("the trigger refuses a table no event kind names, rather than publishing nothing silently", async () => {
    await withRollback(db, async () => {
      await db.exec(`create table publish_probe (id uuid primary key);
        create trigger publish_probe_publish after insert on publish_probe for each row execute function module_event_trigger()`);
      await expect(q(`insert into publish_probe values (gen_random_uuid())`)).rejects.toThrow(/publish_probe is not a record kind any declared event kind names/);
    });
  });
  it("publish_event refuses a kind the declaration does not list for the module", async () => {
    for (const [m, k] of [["sdd", "module_switched"], ["core", "revision_ready"], ["evolve", "revision_ready"], ["sdd", "approver_ended"], ["probe", "revision_ready"]])
      await expect(q(`select publish_event($1, $2, null, gen_random_uuid(), $3)`, [m, k, "0".repeat(64)]), `${m} ${k}`)
        .rejects.toThrow(/ERR_UNPROCESSABLE: \[core:invariant\] This would break an internal invariant of the records, which no act changes: the module declaration lists no event kind/);
  });
});

describe("each declared act yields exactly one event; any other change none (REQ-MOD-08, AC-MOD-05)", () => {
  const f = teamFixtures(() => db);
  let pkg: string; let rev: { id: string; sha: string }; let sub: { id: string; sha: string }; let review: string;
  const content = JSON.stringify({ spec_set: { title: "Events", text: MARK }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: MARK },
    tasks: [{ id: "T-1", title: "t" }], criteria: [{ id: "AC-1", text: MARK, check: "events.test" }] });

  it("a member added, and an evidence reviewer designated", async () => {
    await expectEvents(await act(() => rpc("add_member", [project, R, U.stephen, rid()]))
      , [{ kind: "membership_started", actor: U.stephen, subject: await membership(R) }]);
    const ev = await act(() => rpc("designate_evidence_reviewer", [project, R, U.stephen, rid()]));
    await expectEvents(ev, [{ kind: "evidence_reviewer_designated", actor: U.stephen,
      subject: await idOf(`select id from evidence_reviewer_designations where project_id = $1 and user_id = $2`, [project, R]) }]);
  });
  it("a package and a draft revision publish nothing; the revision made ready publishes revision_ready with its content digest", async () => {
    expect(await act(async () => {
      pkg = (await rpc("create_package", [project, "Events", U.stephen, rid()])).package_id;
      const r = await rpc("create_revision", [pkg, null, content, U.demo, rid()]); rev = { id: r.revision_id, sha: r.content_sha256 };
      await rpc("declare_contribution", [rev.id, U.demo, "authored", null, U.demo, rid()]);
    })).toEqual([]);
    await expectEvents(await act(() => rpc("mark_ready", [rev.id, rev.sha, U.demo, rid()])), [{ kind: "revision_ready", actor: U.demo, subject: rev.id, sha: rev.sha }]);
  });
  it("a review and its finding resolved", async () => {
    const ev = await act(async () => { review = (await rpc("record_review", [rev.id, rev.sha, MARK, JSON.stringify([{ severity: "blocking", text: MARK }]), 1, R, rid()])).review_id; });
    await expectEvents(ev, [{ kind: "review_recorded", actor: R, subject: review }]);
    await expectEvents(await act(() => rpc("resolve_review_finding", [review, 1, MARK, R, rid()])),
      [{ kind: "review_finding_resolved", actor: R, subject: await idOf(`select id from review_finding_resolutions where review_id = $1`, [review]) }]);
  });
  it("an independent review, in a project whose case is one person", async () => {
    const solo = await f.person();
    const p = await f.project(solo);
    const r = await f.revision(p.pkg, solo);
    let ir = "";
    const ev = await act(async () => { ir = await f.independentReview(p.project, r, solo); });
    await expectEvents(ev, [{ kind: "independent_review_recorded", actor: solo, subject: ir }]);
  });
  it("the Gate 1 verdict publishes gate1_verdict only: the revision's change to approved is not a declared change", async () => {
    let decision = "";
    const ev = await act(async () => { decision = (await f.approve(rev, U.stephen)).decision_id; });
    await expectEvents(ev, [{ kind: "gate1_verdict", actor: U.stephen, subject: decision }]);
    expect((await one<{ s: string }>(`select status as s from package_revisions where id = $1`, [rev.id])).s).toBe("approved");
  });
  it("a delivery version submitted, assessed, reviewed, a finding raised and resolved", async () => {
    const ev = await act(async () => { sub = await f.submit(pkg, rev, U.demo); });
    await expectEvents(ev, [{ kind: "delivery_submitted", actor: U.demo, subject: sub.id, sha: sub.sha }]);
    await expectEvents(await act(() => f.assess(sub, R)),
      [{ kind: "assessment_recorded", actor: R, subject: await idOf(`select id from assessments where submission_id = $1`, [sub.id]) }]);
    await expectEvents(await act(() => f.deliveryReview(sub, R)),
      [{ kind: "delivery_review_recorded", actor: R, subject: await idOf(`select id from submission_reviews where submission_id = $1`, [sub.id]) }]);
    let finding = "";
    const ev2 = await act(async () => { finding = (await rpc("raise_finding", [sub.id, sub.sha, "non_blocking", null, MARK, U.stephen, rid()])).finding_id; });
    await expectEvents(ev2, [{ kind: "finding_raised", actor: U.stephen, subject: finding }]);
    await expectEvents(await act(() => rpc("resolve_finding", [finding, "resolved", MARK, U.stephen, rid()])),
      [{ kind: "finding_resolution_recorded", actor: U.stephen, subject: await idOf(`select id from finding_resolutions where finding_id = $1`, [finding]) }]);
  });
  it("a regeneration proof; then the Gate 2 verdict and a release recorded with its content digest", async () => {
    let run = "";
    expect(await act(async () => { run = await f.run(await f.generated(project, { id: rev.id }, U.stephen), rev, U.demo); })).toEqual([]);
    await expectEvents(await act(() => f.prove(run, R)), [{ kind: "regeneration_proof_recorded", actor: R, subject: await idOf(`select id from proofs where run_manifest_id = $1`, [run]) }]);
    let decision = "";
    const ev = await act(async () => { decision = (await f.accept(sub, U.stephen)).decision_id; });
    await expectEvents(ev, [{ kind: "gate2_verdict", actor: U.stephen, subject: decision }]);
    let rel: { release_id: string; content_sha256: string } = { release_id: "", content_sha256: "" };
    const ev2 = await act(async () => { rel = await rpc("record_release", [project, "v1.0.0", "dpl_events", "0145", "c".repeat(64), JSON.stringify([sub.id]), SECRET, U.stephen, rid()]); });
    await expectEvents(ev2, [{ kind: "release_recorded", actor: U.stephen, subject: rel.release_id, sha: rel.content_sha256 }]);
  });
  it("the owner removes a member: membership_ended names the owner (ended_by), and the designation it held ends too", async () => {
    const m = await membership(R);
    const d = await idOf(`select id from evidence_reviewer_designations where project_id = $1 and user_id = $2`, [project, R]);
    await expectEvents(await act(() => rpc("remove_member_by_owner", [project, R, U.stephen, rid()])),
      [{ kind: "membership_ended", actor: U.stephen, subject: m }, { kind: "evidence_reviewer_ended", actor: U.stephen, subject: d }]);
    expect(await one(`select ended_by from memberships where id = $1`, [m])).toEqual({ ended_by: U.stephen });
  });
  it("the approver removes a member: membership_ended names the approver", async () => {
    const [a, b, c, d, e] = [await f.person(), await f.person(), await f.person(), await f.person(), await f.person()];
    const p = await f.project(a, [b, c, d, e]);   // five current members: the removal does not lower the case (REQ-TEAM-08)
    const m = await idOf(`select id from memberships where project_id = $1 and user_id = $2 and effective_to is null`, [p.project, e]);
    await expectEvents(await act(() => rpc("remove_member", [p.project, e, a, rid()])), [{ kind: "membership_ended", actor: a, subject: m }]);
    expect(await one(`select ended_by from memberships where id = $1`, [m])).toEqual({ ended_by: a });
  });
  it("the owner ends an admission: membership_ended names the owner for each membership it ends", async () => {
    const x = await f.person();
    const p = await f.project(await f.person());
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3), ($4, $2, $3)`, [project, x, U.stephen, p.project]);
    const ms = (await q<{ id: string }>(`select id from memberships where user_id = $1 order by project_id = $2 desc`, [x, project])).map((r) => r.id);
    const ev = await act(() => rpc("end_admission", [x, "left the organization", U.stephen, rid()]));
    await expectEvents([...ev].sort((u, v) => ms.indexOf(u.subject_id) - ms.indexOf(v.subject_id)),
      ms.map((m) => ({ kind: "membership_ended", actor: U.stephen, subject: m })));
    expect(await q(`select ended_by from memberships where user_id = $1`, [x])).toEqual([{ ended_by: U.stephen }, { ended_by: U.stephen }]);
  });
  it("an approver change publishes approver_assigned once: the previous assignment's end is not a declared change", async () => {
    const ev = await act(() => rpc("appoint_approver", [project, U.demo, U.stephen, rid()]));
    await expectEvents(ev, [{ kind: "approver_assigned", actor: U.stephen,
      subject: await idOf(`select id from approver_assignments where project_id = $1 and effective_to is null`, [project]) }]);
    expect(await one(`select count(*)::int as n from approver_assignments where project_id = $1 and user_id = $2 and effective_to is not null`, [project, U.stephen])).toEqual({ n: 1 });
  });
  it("the module switch publishes module_switched, the core's, also when SDD goes off; an unchanged answer publishes nothing", async () => {
    for (const s of ["off", "on"]) {
      const ev = await act(() => rpc("set_module_state", ["sdd", s, U.stephen, rid()]));
      await expectEvents(ev, [{ kind: "module_switched", actor: U.stephen, table: "module_switches",
        subject: await idOf(`select id from module_switches where module = 'sdd' order by set_at desc limit 1`, []) }]);
    }
    expect(await act(() => rpc("set_module_state", ["sdd", "on", U.stephen, rid()]))).toEqual([]);
  });
  it("covers every event kind SDD and the core declare (god_record_entry under plan §6 row GOD-03: tests/god_record.test.ts)", () => {
    expect([...covered].sort()).toEqual(declared.map((d) => d.kind).filter((k) => k !== "god_record_entry").sort());
  });
  it("an insert with other values and an update that is not the declared change publish nothing", async () => {
    await withRollback(db, async () => {
      const from = await top();
      // a revision's status changed other than to ready, or rewritten as it is; an ended range rewritten; every row of each kind
      // rewritten as it is. A kind whose rows are immutable refuses the update: nothing is published either way.
      const statements = [
        [`update package_revisions set status = 'superseded' where id = $1`, [rev.id]],
        [`update package_revisions set status = status where id = $1`, [rev.id]],
        [`update memberships set effective_to = effective_to where effective_to is not null`, []],
        [`update evidence_reviewer_designations set effective_to = effective_to where effective_to is not null`, []],
        ...publishingKinds.map((t) => [`update public."${t}" set id = id`, []] as const),
      ] as const;
      let refused = 0;
      for (const [sql, p] of statements) {
        await db.exec("savepoint s");
        try { await q(sql, [...p]); await db.exec("release savepoint s"); }
        catch { refused++; await db.exec("rollback to savepoint s"); }
      }
      expect(refused).toBeLessThan(statements.length);
      expect(await since(from)).toEqual([]);
    });
  });
});

describe("the digest, the order and the stream's immutability (REQ-MOD-07, REQ-MOD-08; ADR-015 points 1 and 2)", () => {
  it("a canonical digest does not depend on the session's time zone", async () => {
    await withRollback(db, async () => {
      await db.exec(`set local timezone to 'Asia/Ho_Chi_Minh'`);
      const from = await top();
      const u = randomUUID();
      await q(`insert into users (id, email, admitted_at) values ($1, 'events.zone.synthetic@example.test', now())`, [u]);
      await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, u, U.stephen]);
      const [e] = await since(from);
      const local = (await one<{ j: string }>(`select to_jsonb(m)::text as j from memberships m where id = $1`, [e.subject_id])).j;
      expect(local).toMatch(/\+07:00/);
      expect(e.record_sha256).not.toBe(createHash("sha256").update(local).digest("hex"));
      await db.exec(`set local timezone to 'UTC'`);
      const utc = (await one<{ j: string }>(`select to_jsonb(m)::text as j from memberships m where id = $1`, [e.subject_id])).j;
      expect(e.record_sha256).toBe(createHash("sha256").update(utc).digest("hex"));
    });
  });
  it("seq runs from 1 with no gap, also after a writer that published and rolled back", async () => {
    let inside = 0;
    await withRollback(db, async () => {
      await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, U.outsider, U.stephen]);
      inside = await top();
    });
    const n = await top();
    expect(inside).toBe(n + 1);
    const ev = await act(() => q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, U.outsider, U.stephen]));
    expect(ev.map((e) => e.seq)).toEqual([n + 1]);
    expect(await one(`select count(*)::int as n, min(seq)::int as lo, max(seq)::int as hi from module_events`)).toEqual({ n: n + 1, lo: 1, hi: n + 1 });
  });
  it("a writer that published holds the stream's lock until its transaction ends, so seq order is commit order", async () => {
    await withRollback(db, async () => {
      // PGlite's one backend shows its locks with no pid
      const lock = `select count(*)::int as n from pg_locks where locktype = 'advisory' and coalesce(pid, pg_backend_pid()) = pg_backend_pid() and objsubid = 1
        and classid = ((hashtextextended('module:events', 0) >> 32) & 4294967295)::oid and objid = (hashtextextended('module:events', 0) & 4294967295)::oid`;
      expect(await one(lock)).toEqual({ n: 0 });
      await q(`update memberships set effective_to = now() where project_id = $1 and user_id = $2 and effective_to is null`, [project, U.outsider]);
      expect(await one(lock)).toEqual({ n: 1 });
    });
  });
  it.skipIf(!process.env.STAGING_DATABASE_URL)("two concurrent writers: the second waits for the first's commit and takes the next seq", async () => {
    const [a, b] = [randomUUID(), randomUUID()];
    await q(`insert into users (id, email, admitted_at) values ($1, 'events.race.a@example.test', now()), ($2, 'events.race.b@example.test', now())`, [a, b]);
    const from = await top();
    await withSessions(db, 2, async ([s1, s2]) => {
      await s1.query("begin"); await s2.query("begin");
      await s1.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, a, U.stephen]);
      const second = s2.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, b, U.stephen]);
      for (let i = 0; i < 100; i++) {
        const w = (await db.query<{ w: string | null }>(`select wait_event as w from pg_stat_activity where pid = $1`, [s2.pid])).rows[0]?.w;
        if (w === "advisory") break;
        await new Promise((r) => setTimeout(r, 50));
      }
      expect((await db.query<{ w: string | null }>(`select wait_event as w from pg_stat_activity where pid = $1`, [s2.pid])).rows[0].w).toBe("advisory");
      await s1.query("commit"); await second; await s2.query("commit");
    });
    const ev = await since(from);
    const users = await q<{ id: string; user_id: string }>(`select id, user_id from memberships where id = any($1::uuid[])`, [ev.map((e) => e.subject_id)]);
    expect(ev.map((e) => [e.seq, users.find((u) => u.id === e.subject_id)!.user_id])).toEqual([[from + 1, a], [from + 2, b]]);
  });
  it("an event cannot be changed or deleted, even by the table's owner; the stream cannot be truncated", async () => {
    const n = await top();
    await expect(q(`update module_events set kind = 'x' where seq = 1`)).rejects.toThrow(/module_events rows are immutable/);
    await expect(q(`delete from module_events where seq = 1`)).rejects.toThrow(/module_events rows are immutable/);
    await expect(q(`truncate module_events`)).rejects.toThrow(/TRUNCATE is refused/);
    expect(await top()).toBe(n);
  });
});

describe("a module that is off publishes nothing; switching on replays nothing (REQ-MOD-04, REQ-MOD-06, REQ-MOD-07; ADR-015 point 4)", () => {
  it("a core writer's change to an off module's record is not published, and switching on does not publish it later", async () => {
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, L, U.stephen]);
    const off = await act(() => rpc("set_module_state", ["sdd", "off", U.stephen, rid()]));
    expect(off.map((e) => [e.module, e.kind])).toEqual([["core", "module_switched"]]);
    try {
      const ended = await act(() => rpc("end_admission", [L, "left the organization", U.stephen, rid()]));
      expect(ended).toEqual([]);
      expect(await one(`select count(*)::int as n from memberships where user_id = $1 and effective_to is not null and ended_by = $2`, [L, U.stephen])).toEqual({ n: 1 });
      // a direct call publishes nothing either, and a transaction a core writer marked writes but publishes nothing
      expect(await one(`select publish_event('sdd', 'membership_started', $1, gen_random_uuid(), $2) as s`, [U.stephen, "0".repeat(64)])).toEqual({ s: null });
      await withRollback(db, async () => {
        const from = await top();
        await db.exec(`select set_config('cyberos.core_write', 'end_admission', true)`);
        await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, L, U.stephen]);
        expect(await since(from)).toEqual([]);
      });
    } finally {
      const on = await act(() => rpc("set_module_state", ["sdd", "on", U.stephen, rid()]));
      expect(on.map((e) => [e.module, e.kind])).toEqual([["core", "module_switched"]]);   // nothing replayed
    }
  });
});

describe("memberships.ended_by: who ended a membership (T-MOD01-05)", () => {
  it("is nullable with no default and a foreign key to users; a membership ended before 0145 keeps it null", async () => {
    const old = await openLocalAt("0144");
    try {
      const { project: p } = await seed(old);
      const x = "00000000-0000-4000-8000-0000000000e3";
      await old.query(`insert into users (id, email, admitted_at) values ($1, 'events.old.synthetic@example.test', now())`, [x]);
      await old.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, x, U.stephen]);
      await old.query(`select remove_member_by_owner($1, $2, $3, $4)`, [p, x, U.stephen, rid()]);   // 0139's definition: effective_to only
      await old.exec(readFileSync(join(APP, "supabase/migrations/0145_module_events.sql"), "utf8"));
      const col = (await old.query<{ nullable: string; dflt: string | null }>(`select is_nullable as nullable, column_default as dflt
          from information_schema.columns where table_schema = 'public' and table_name = 'memberships' and column_name = 'ended_by'`)).rows;
      expect(col).toEqual([{ nullable: "YES", dflt: null }]);
      expect((await old.query<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint
          where conrelid = 'public.memberships'::regclass and contype = 'f' and pg_get_constraintdef(oid) like '%(ended_by)%'`)).rows)
        .toEqual([{ d: "FOREIGN KEY (ended_by) REFERENCES users(id)" }]);
      expect((await old.query(`select effective_to is not null as ended, ended_by from memberships where user_id = $1`, [x])).rows)
        .toEqual([{ ended: true, ended_by: null }]);
      expect((await old.query<{ n: number }>(`select count(*)::int as n from memberships where ended_by is not null`)).rows[0].n).toBe(0);
    } finally { await old.close(); }
  });
  it("only the five writers set effective_to, and each sets ended_by to the acting user with it", () => {
    const writers = [...functionBodies].filter(([, b]) => /update\s+memberships\s+set\b[^;]*\beffective_to\b/i.test(b)).map(([n]) => n).sort();
    // T-AGT01-01 (migration agent_accounts): the retirement trigger of an agent account ends its memberships; its acting user
    // is the retirement's (retire_service_identity writes retired_by = p_actor)
    expect(writers).toEqual(["end_admission_rights", "end_identity_rights", "remove_member", "remove_member_by_owner", "service_identity_retired_memberships"]);
    for (const w of writers.filter((x) => x !== "service_identity_retired_memberships"))
      expect(functionBodies.get(w), w).toMatch(/update memberships set effective_to = now\(\), ended_by = p_actor where/);
    expect(functionBodies.get("service_identity_retired_memberships"))
      .toMatch(/update memberships set effective_to = now\(\), ended_by = new\.retired_by where/);
  });
  it("the range guard lets ended_by change once, from null, with the end, and no other way", async () => {
    await withRollback(db, async () => {
      const x = (await one<{ id: string }>(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3) returning id`, [project, R, U.stephen])).id;
      await q(`update memberships set effective_to = now(), ended_by = $2 where id = $1`, [x, U.stephen]);
      expect(await q(`select ended_by from memberships where id = $1`, [x])).toEqual([{ ended_by: U.stephen }]);
      await expect(q(`update memberships set ended_by = $2 where id = $1`, [x, U.demo])).rejects.toThrow(ONCE);
    });
    await withRollback(db, async () => {
      const x = (await one<{ id: string }>(`select id from memberships where ended_by is not null limit 1`)).id;
      await expect(q(`update memberships set ended_by = null where id = $1`, [x])).rejects.toThrow(ONCE);
    });
    await withRollback(db, async () => {   // any other column stays refused by the range guard
      const x = (await one<{ id: string }>(`select id from memberships where ended_by is not null limit 1`)).id;
      await expect(q(`update memberships set user_id = $2 where id = $1`, [x, U.demo])).rejects.toThrow(/a range is only ever ended, once/);
    });
  });
  // review round 2, L5: an actor names an end the membership has, and only the end it was ended with
  it("a current membership cannot carry ended_by: the check memberships_ended_by_with_end refuses it, on insert and on update", async () => {
    await withRollback(db, async () => {
      await expect(q(`insert into memberships (project_id, user_id, created_by, ended_by) values ($1, $2, $3, $3)`, [project, R, U.stephen]))
        .rejects.toThrow(/memberships_ended_by_with_end/);
    });
    await withRollback(db, async () => {
      const x = (await one<{ id: string }>(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3) returning id`, [project, R, U.stephen])).id;
      await expect(q(`update memberships set ended_by = $2 where id = $1`, [x, U.stephen])).rejects.toThrow(/memberships_ended_by_with_end/);
    });
  });
  it("a membership already ended without an actor (as before 0145) is never given one later", async () => {
    await withRollback(db, async () => {
      const x = (await one<{ id: string }>(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3) returning id`, [project, R, U.stephen])).id;
      await q(`update memberships set effective_to = now() where id = $1`, [x]);   // ended as a writer before 0145 ended it
      await expect(q(`update memberships set ended_by = $2 where id = $1`, [x, U.stephen])).rejects.toThrow(ONCE);
    });
  });
  it("the three writers still end a membership with their actor", async () => {
    for (const w of ["remove_member", "remove_member_by_owner", "end_admission"] as const) await withRollback(db, async () => {
      const x = randomUUID();
      await q(`insert into users (id, email, admitted_at) values ($1, 'events.ended.synthetic@example.test', now())`, [x]);
      for (const u of [R, x]) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, u, U.stephen]);
      // remove_member is the project approver's (appointed earlier in this file); the other two the organization owner's
      const actor = w === "remove_member" ? (await one<{ u: string }>(`select user_id as u from approver_assignments where project_id = $1 and effective_to is null`, [project])).u : U.stephen;
      const r = w === "end_admission" ? await rpc(w, [x, "left the organization", actor, rid()]) : await rpc(w, [project, x, actor, rid()]);
      expect(r.status, w).toBe(w === "end_admission" ? "ended" : "removed");
      expect(await q(`select ended_by from memberships where user_id = $1 and effective_to is not null`, [x]), w).toEqual([{ ended_by: actor }]);
    });
  });
});

describe("one writer, one lock, no client and no route (DEC-248 clause 3; ADR-015 points 2 and 3, ADR-016 point 3)", () => {
  it("publish_event is the only function that writes the stream, and with read_module_events the only one that names it", () => {
    // god_kind_names gives each record kind its plain name (T-GOD03-04, migration 0182); it names the table as a word, and it
    // neither reads nor writes the stream, so the scan reads it without that one name
    const naming = [...functionBodies]
      .filter(([n, b]) => /\bmodule_events\b/.test(n === "god_kind_names" ? b.replace('"module_events": "module record events",', "") : b))
      .map(([n]) => n).sort();
    expect(naming).toEqual(["publish_event", "read_module_events"]);
    expect(functionBodies.get("god_kind_names")).toContain('"module_events": "module record events",');
    expect(functionBodies.get("read_module_events")).not.toMatch(/insert\s+into|update\s+module_events|delete\s+from/i);
  });
  it("publish_event takes the stream's lock and no other; nothing else takes it; only the GOD record's writer takes that record's lock", () => {
    const body = functionBodies.get("publish_event")!;
    expect([...body.matchAll(/pg_advisory_xact_lock\(([^;]*)\);/g)].map((m) => m[1])).toEqual(["hashtextextended('module:events', 0)"]);
    expect([...functionBodies].filter(([, b]) => b.includes("'module:events'")).map(([n]) => n)).toEqual(["publish_event"]);
    // the GOD record's lock (0146) is taken by append_god_entry, before it publishes (tests/god_record.test.ts), and by the holding's
    // writers of 0147 before their first write (tests/god_grants.test.ts), by 0148's act functions: propose_god_act and
    // approve_god_act whole, use_god_act in its shared form, each before its first row lock or write (ADR-015 point 2), and by
    // 0149's record_god_restore before it reads the head it appends after; 0237's create_direction_token takes it shared just before use_god_act does
    expect([...functionBodies].filter(([, b]) => b.includes("'god:record'")).map(([n]) => n).sort()).toEqual(["append_god_entry", "approve_god_act", "correct_god_entry", "create_direction_token", "end_admission", "grant_god", "hand_over_org_admin", "move_org_admin", "propose_god_act", "record_god_restore", "recover_owner", "retire_service_identity", "revoke_direction_token", "revoke_god", "rotate_service_credential", "set_answerable_person", "use_god_act"]);   // 0150: not pair_device, which takes it only through use_god_act (review5 low 5); T-GOD02-09 adds three
  });
  it("publish_event reads the module's state after it takes the stream's lock (review round 2, H1)", () => {
    const body = functionBodies.get("publish_event")!;
    expect(body.indexOf("'module:events'")).toBeGreaterThan(0);
    expect(body.indexOf("'module:events'")).toBeLessThan(body.indexOf("module_state(p_module)"));
  });
  it("the trigger and set_module_state publish only through publish_event, set_module_state after its history row", () => {
    expect(functionBodies.get("module_event_trigger")).toMatch(/perform publish_event\(k\.module, k\.kind,/);
    expect(functionBodies.get("set_module_state")).toMatch(/returning \* into s;\s+perform publish_event\('core', 'module_switched', p_actor, s\.id, module_record_sha256\(s\)\);/);
  });
  it("no client role and not the service role can write or read the stream directly; only read_module_events is the service role's", async () => {
    for (const role of ["anon", "authenticated", "service_role"])
      for (const priv of ["select", "insert", "update", "delete", "truncate"])
        expect((await one<{ ok: boolean }>(`select has_table_privilege($1, 'public.module_events', $2) as ok`, [role, priv])).ok, `${role} ${priv}`).toBe(false);
    const fns = ["publish_event(text, text, uuid, uuid, text)", "module_event_trigger()", "module_event_kinds()", "module_stream_readers()",
      "module_record_sha256(anyelement)", "read_module_events(text, bigint, integer)"];
    for (const fn of fns) for (const role of ["anon", "authenticated", "service_role"]) {
      const ok = (await one<{ ok: boolean }>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, `public.${fn}`])).ok;
      expect(ok, `${role} ${fn}`).toBe(role === "service_role" && fn.startsWith("read_module_events"));
    }
    await expect(asRole(db, "service_role", () => q(`select publish_event('core', 'module_switched', null, gen_random_uuid(), $1)`, ["0".repeat(64)]))).rejects.toThrow(/permission denied/);
    expect((await one<{ rls: boolean }>(`select relrowsecurity as rls from pg_class where oid = 'public.module_events'::regclass`)).rls).toBe(true);
  });
  it("nothing the application serves names the stream's writer, reader or table (comments aside): no route reaches it", () => {
    const hits: string[] = [];
    // god.ts GOD_RECORD_KIND_NAMES gives the table its plain name for a GOD act's statement (T-GOD03-04), and GOD_KIND_RISK
    // sorts the table in one line (T-GOD03-06); the two lines name no function and reach no route
    const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1").replace(/^ {2}module_events: "module record events",$/m, "").replace(/^ {4}"module_events",$/m, "")
      .replace(/^ {2}module_events: "The log of a module's records\. It decides nothing\.",$/m, "");   // channels.ts RULE_TABLES_OUTSIDE (T-V047-01)
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/publish_event|read_module_events|module_events|module_stream_readers/.test(code(readFileSync(p, "utf8")))) hits.push(p); } };
    walk(join(APP, "src"));
    expect(hits).toEqual([]);
  });
});

describe("a scan of the stream after the suite (AC-MOD-05; plan §6 row MOD-05)", () => {
  it("finds no value of a record's text fields and no seeded secret", async () => {
    const stream = (await one<{ s: string }>(`select coalesce(json_agg(e order by e.seq)::text, '[]') as s from module_events e`)).s;
    expect(JSON.parse(stream).length).toBeGreaterThan(declared.length);
    expect(stream).not.toContain(MARK); expect(stream).not.toContain(SECRET);
    // an event's module and kind are declared identifiers, its digest 64 hex characters, its actor and subject identifiers
    const events = await q<Record<string, string | null>>(`select seq::text, module, kind, occurred_at::text, actor_id::text, subject_id::text, record_sha256 from module_events`);
    for (const e of events) {
      expect(declared.some((d) => d.module === e.module && d.kind === e.kind), `${e.module} ${e.kind}`).toBe(true);
      expect(e.record_sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    // and no column of an event equals a text value of any table, digests and identifiers aside (pointers, never content)
    const values = new Set<string>();
    const cols = await q<{ t: string; c: string }>(`select c.relname as t, a.attname as c from pg_attribute a join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'module_events' and a.attnum > 0
      and not a.attisdropped and format_type(a.atttypid, a.atttypmod) in ('text', 'jsonb')`);
    const pointer = /^([0-9a-f]{64}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
    for (const { t, c } of cols)
      for (const r of await q<{ v: string | null }>(`select "${c}"::text as v from public."${t}"`)) if (r.v && !pointer.test(r.v)) values.add(r.v);
    expect(values.has(SECRET)).toBe(true);   // the scan reads the seeded secret where it was written
    const leaks = events.flatMap((e) => Object.entries(e).filter(([k, v]) => k !== "module" && k !== "kind" && v !== null && values.has(v)).map(([k, v]) => `${e.seq}.${k}=${v}`));
    expect(leaks).toEqual([]);
  });
});
