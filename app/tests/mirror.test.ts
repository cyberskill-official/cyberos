// T-PLAN02-05 (architecture section 4 step 2; plan section 3 attachments; ADR-004; runbook sections 0 and 4): the copy-on-bind
// mirror job and the hourly parity sweeper, run against in-memory stores (tests/mirror-fakes.ts) holding synthetic objects and
// the real migrations under PGlite. The deciding evidence is the parity report this file writes to
// tests/reports/mirror-parity.json: the sweeps of one synthetic history (first copy, clean, faults injected, repeat, after the
// runbook's by-hash rehydration), each also recorded in mirror_parity_runs (migration 0089). tests/reports/ is not committed; with
// MIRROR_PARITY_EVIDENCE=<path> the run also writes the same report there, for a copy kept in custody under
// sdd/records/evidence/ops/ (e.g. MIRROR_PARITY_EVIDENCE=../sdd/records/evidence/ops/mirror-parity-<date>.json npx vitest run tests/mirror.test.ts).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { asRole, open, seed, U, type Db } from "./db";
import { MemoryStore, rpcClient } from "./mirror-fakes";
import { MIRROR_DB_CALL_TIMEOUT_MS, mirrorObject, mirrorPath, parityAlert, sweepMirror, type MirrorStores, type ParityReport } from "@/domain/mirror";

const FNS = ["mirror_objects(text,integer,text)", "record_object_mirror(text,text,text)", "record_mirror_parity(jsonb)", "mirror_parity_last()"];
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
/** Synthetic object i: 64 bytes, all distinct. */
const bytesOf = (i: number) => new Uint8Array(Buffer.concat([createHash("sha256").update(`synthetic ${i} a`).digest(), createHash("sha256").update(`synthetic ${i} b`).digest()]));
type Obj = { i: number; bytes: Uint8Array; sha: string; path: string };

async function world(n: number) {
  const db = await open(); const { project } = await seed(db);
  const source = new MemoryStore(); const mirror = new MemoryStore(); const stores: MirrorStores = { source, mirror };
  const objs: Obj[] = [];
  for (let i = 0; i < n; i++) {
    const bytes = bytesOf(i); const s = sha(bytes); const path = `evidence/${project}/${s}/${randomUUID()}`;
    await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, $2, 'text/plain', $3, $4)`, [s, bytes.byteLength, path, U.stephen]);
    source.files.set(path, { bytes, contentType: "text/plain" });
    objs.push({ i, bytes, sha: s, path });
  }
  objs.sort((a, b) => (a.sha < b.sha ? -1 : 1));
  return { db, client: rpcClient(db), source, mirror, stores, objs };
}
const statusOf = async (db: Db) => Object.fromEntries((await db.query<{ sha256: string; mirror_status: string }>(`select sha256, mirror_status from objects`)).rows.map((r) => [r.sha256, r.mirror_status]));
let minute = 0;
const clock = () => new Date(Date.UTC(2026, 9, 22, 0, minute++));   // deterministic report times

describe("migration 0089: the mirror's records", () => {
  let db: Db;
  beforeAll(async () => { ({ db } = await world(1)); });

  it("the four functions are server-only; the two logs have no client grant", async () => {
    for (const fn of FNS) for (const role of ["anon", "authenticated"])
      expect((await db.query<{ ok: boolean }>(`select has_function_privilege($1, $2, 'EXECUTE') ok`, [role, fn])).rows[0].ok, `${role} ${fn}`).toBe(false);
    for (const fn of FNS) expect((await db.query<{ ok: boolean }>(`select has_function_privilege('service_role', $1, 'EXECUTE') ok`, [fn])).rows[0].ok, fn).toBe(true);
    for (const t of ["object_mirror_log", "mirror_parity_runs"]) for (const role of ["anon", "authenticated"])
      expect((await db.query<{ ok: boolean }>(`select has_table_privilege($1, $2, 'SELECT') ok`, [role, t])).rows[0].ok, `${role} ${t}`).toBe(false);
  });

  it("record_object_mirror moves the status with a reason, logs only a change, and refuses anything else", async () => {
    const s = (await db.query<{ sha256: string }>(`select sha256 from objects`)).rows[0].sha256;
    const call = (st: unknown, d: unknown, x = s) => db.query<{ r: Record<string, unknown> }>(`select record_object_mirror($1, $2, $3) r`, [x, st, d]);
    await expect(call("pending", "x")).rejects.toThrow(/ERR_UNPROCESSABLE/);
    await expect(call("mirrored", "  ")).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: a mirror status change needs its reason/);
    await expect(call("mirrored", "x", "f".repeat(64))).rejects.toThrow(/ERR_NOT_FOUND/);
    expect((await call("failed", "store unavailable")).rows[0].r).toEqual({ sha256: s, mirror_status: "failed", previous: "pending", changed: true });
    expect((await call("failed", "again")).rows[0].r).toMatchObject({ changed: false });
    expect((await db.query(`select from_status, to_status, detail from object_mirror_log`)).rows).toEqual([{ from_status: "pending", to_status: "failed", detail: "store unavailable" }]);
  });

  it("record_mirror_parity takes only a mirror-parity/1 report", async () => {
    for (const bad of [{}, { schema: "mirror-parity/1", parity: true, unresolved: 0 }, { schema: "x", parity: true, unresolved: 0, started_at: "2026-10-22T00:00:00Z", finished_at: "2026-10-22T00:00:00Z" }])
      await expect(db.query(`select record_mirror_parity($1)`, [JSON.stringify(bad)])).rejects.toThrow(/ERR_UNPROCESSABLE/);
    expect((await db.query<{ r: unknown }>(`select mirror_parity_last() r`)).rows[0].r).toBeNull();
  });

  it("both logs are history: UPDATE, DELETE and TRUNCATE are refused, the service role included", async () => {
    await db.query(`select record_mirror_parity($1)`, [JSON.stringify({ schema: "mirror-parity/1", parity: true, unresolved: 0, hash_cursor: null, started_at: "2026-10-22T00:00:00Z", finished_at: "2026-10-22T00:01:00Z" })]);
    for (const t of ["object_mirror_log", "mirror_parity_runs"]) {
      await expect(db.query(`update ${t} set created_at = now()`)).rejects.toThrow(/immutable/);
      await expect(db.query(`delete from ${t}`)).rejects.toThrow(/immutable/);
      expect((await db.query<{ ok: boolean }>(`select has_table_privilege('service_role', $1, 'TRUNCATE') ok`, [t])).rows[0].ok).toBe(false);
      await db.exec("begin");
      try { await expect(db.exec(`truncate ${t} cascade`)).rejects.toThrow(/immutable/); } finally { await db.exec("rollback"); }
    }
    await asRole(db, "service_role", async () => { await expect(db.query(`delete from mirror_parity_runs`)).rejects.toThrow(/immutable/); });
  });
});

describe("copy-on-bind and the hourly parity sweeper on synthetic objects (T-PLAN02-05)", () => {
  let w: Awaited<ReturnType<typeof world>>; const runs: Array<{ label: string; report: ParityReport }> = [];
  const sweep = async (label: string) => { const report = await sweepMirror(w.client, w.stores, { now: clock }); runs.push({ label, report }); return report; };
  const o = (k: number) => w.objs[k];
  beforeAll(async () => { w = await world(8); });

  it("copy-on-bind copies the verified bytes to objects/<sha256>, keeps a good copy, and fails a source that does not match", async () => {
    expect(await mirrorObject(w.client, w.stores, o(0).sha)).toEqual({ sha256: o(0).sha, mirror_status: "mirrored", action: "copied" });
    expect(w.mirror.files.get(mirrorPath(o(0).sha))).toEqual({ bytes: o(0).bytes, contentType: "text/plain" });
    expect(await mirrorObject(w.client, w.stores, o(0).sha)).toMatchObject({ action: "present", mirror_status: "mirrored" });
    expect(w.mirror.writes).toEqual([{ path: mirrorPath(o(0).sha), overwrite: false }]);   // written once, never with a random suffix

    w.source.files.set(o(1).path, { bytes: bytesOf(99), contentType: "text/plain" });      // same length, other bytes
    expect(await mirrorObject(w.client, w.stores, o(1).sha)).toMatchObject({ action: "failed", mirror_status: "failed", detail: expect.stringMatching(/do not match/) });
    expect(w.mirror.files.has(mirrorPath(o(1).sha))).toBe(false);                            // nothing unverified reaches the mirror
    w.source.files.set(o(1).path, { bytes: o(1).bytes, contentType: "text/plain" });
    await expect(mirrorObject(w.client, w.stores, "e".repeat(64))).rejects.toThrow(/no object/);
    expect((await w.db.query(`select sha256, from_status, to_status from object_mirror_log order by created_at, to_status desc`)).rows).toEqual([
      { sha256: o(0).sha, from_status: "pending", to_status: "mirrored" }, { sha256: o(1).sha, from_status: "pending", to_status: "failed" }]);
  });

  it("first sweep: lists both sides, copies every object not yet mirrored (the failed one retried) and records the report", async () => {
    const r = await sweep("first sweep after binding: copies the 7 objects not yet mirrored");
    expect(r).toMatchObject({ objects: 8, parity: false, unresolved: 0, source: { listed: 8 }, mirror: { listed: 1 } });
    expect(r.counts).toMatchObject({ missing_in_mirror: 7, repaired: 7, repair_failed: 0, ok: 1, hash_verified: 1 });
    expect(Object.values(await statusOf(w.db))).toEqual(Array(8).fill("mirrored"));
    for (const x of w.objs) expect(sha(w.mirror.files.get(mirrorPath(x.sha))!.bytes)).toBe(x.sha);
    const last = (await w.db.query<{ r: { parity: boolean; report: ParityReport } }>(`select mirror_parity_last() r`)).rows[0].r;
    expect(last.report).toEqual(JSON.parse(JSON.stringify(r)));
  });

  it("clean sweep: list and SHA-256 parity on every object, nothing written", async () => {
    const writes = w.mirror.writes.length;
    const r = await sweep("clean: list and SHA-256 parity");
    expect(r).toMatchObject({ objects: 8, parity: true, unresolved: 0, mismatches: [], orphans: [], hash_cursor: null });
    expect(r.counts).toEqual({ ok: 8, hash_verified: 8, unverified: 0, repaired: 0, repair_failed: 0, missing_in_mirror: 0, mirror_mismatch: 0,
      mirror_unreadable: 0, missing_in_source: 0, source_mismatch: 0, source_unreadable: 0, orphans_in_mirror: 0 });
    expect(w.mirror.writes.length).toBe(writes);
  });

  it("faults on both sides: each is found by list or hash; the mirror is repaired from a verified source, the source never", async () => {
    w.mirror.files.delete(mirrorPath(o(2).sha));                                                                // mirror copy lost
    w.mirror.files.set(mirrorPath(o(3).sha), { bytes: bytesOf(103), contentType: "text/plain" });              // altered, same length
    w.mirror.files.set(mirrorPath(o(4).sha), { bytes: o(4).bytes.slice(0, 10), contentType: "text/plain" });   // truncated
    w.source.files.set(o(5).path, { bytes: bytesOf(105), contentType: "text/plain" });                         // source altered
    w.source.files.delete(o(6).path); w.mirror.files.delete(mirrorPath(o(6).sha));                             // lost on both sides
    const orphan = mirrorPath(sha(bytesOf(200)));
    w.mirror.files.set(orphan, { bytes: bytesOf(200), contentType: "text/plain" });                            // no object row
    const r = await sweep("faults injected: 3 mirror faults repaired, source faults and the orphan reported");
    expect(r.counts).toEqual({ ok: 3, hash_verified: 5, unverified: 0, repaired: 3, repair_failed: 1, missing_in_mirror: 2, mirror_mismatch: 2,
      mirror_unreadable: 0, missing_in_source: 1, source_mismatch: 1, source_unreadable: 0, orphans_in_mirror: 1 });
    expect(r).toMatchObject({ parity: false, unresolved: 4, orphans: [orphan] });
    const kinds = r.mismatches.map((m) => [w.objs.findIndex((x) => x.sha === m.sha256), m.side, m.kind, m.repaired]);
    expect(kinds.sort()).toEqual([[2, "mirror", "missing", true], [3, "mirror", "hash", true], [4, "mirror", "size", true],
      [5, "source", "hash", false], [6, "mirror", "missing", false], [6, "source", "missing", false]].sort());
    for (const k of [2, 3, 4, 5]) expect(sha(w.mirror.files.get(mirrorPath(o(k).sha))!.bytes)).toBe(o(k).sha);
    expect(w.mirror.files.has(orphan)).toBe(true);                                                             // append-only: never deleted
    expect(sha(w.source.files.get(o(5).path)!.bytes)).not.toBe(o(5).sha);                                      // the source is not rewritten
    const st = await statusOf(w.db);
    expect(st[o(6).sha]).toBe("failed"); expect(st[o(5).sha]).toBe("mirrored");
    expect((await w.db.query(`select detail from object_mirror_log where sha256 = $1 and to_status = 'failed'`, [o(6).sha])).rows).toEqual([{ detail: `sweeper: source object missing at ${o(6).path}` }]);
  });

  it("the next hour: repaired copies hold; what needs the runbook is reported again, not re-logged", async () => {
    const logs = (await w.db.query(`select 1 from object_mirror_log`)).rows.length;
    const r = await sweep("next hour: only the faults that need the runbook remain");
    expect(r.counts).toMatchObject({ ok: 6, hash_verified: 7, repaired: 0, repair_failed: 1, missing_in_mirror: 1, mirror_mismatch: 0, missing_in_source: 1, source_mismatch: 1, orphans_in_mirror: 1 });
    expect(r.unresolved).toBe(4);
    expect((await w.db.query(`select 1 from object_mirror_log`)).rows.length).toBe(logs);
  });

  it("after the runbook's section 4 rehydration by hash, the sweeper completes the mirror; only the orphan remains", async () => {
    w.source.files.set(o(5).path, { bytes: w.mirror.files.get(mirrorPath(o(5).sha))!.bytes, contentType: "text/plain" });   // from the mirror, by hash
    w.source.files.set(o(6).path, { bytes: o(6).bytes, contentType: "text/plain" });                                         // from another copy
    const r = await sweep("after rehydration by hash (runbook section 4)");
    expect(r.counts).toMatchObject({ ok: 7, hash_verified: 7, repaired: 1, repair_failed: 0, missing_in_mirror: 1, orphans_in_mirror: 1 });
    expect(r.unresolved).toBe(1);
    expect((await statusOf(w.db))[o(6).sha]).toBe("mirrored");
    expect((await w.db.query<{ n: number }>(`select count(*)::int n from mirror_parity_runs`)).rows[0].n).toBe(runs.length);

    const evidence = JSON.stringify({
      task: "T-PLAN02-05", evidence: "parity report on test data (synthetic objects, in-memory stores, PGlite)", generated_by: "tests/mirror.test.ts",
      objects: w.objs.map((x) => ({ sha256: x.sha, size_bytes: x.bytes.byteLength, storage_path: x.path })), runs }, null, 2) + "\n";
    for (const path of ["tests/reports/mirror-parity.json", process.env.MIRROR_PARITY_EVIDENCE].filter((p): p is string => !!p)) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, evidence);
    }
  });
});

describe("hash rotation and the maintenance guard", () => {
  let w: Awaited<ReturnType<typeof world>>;
  beforeAll(async () => { w = await world(5); for (const x of w.objs) await mirrorObject(w.client, w.stores, x.sha); });

  it("a byte budget re-hashes mirrored objects in turn, resuming after the last run's cursor, until every one was covered", async () => {
    const budget = 2 * 64 * 2;   // two 64-byte objects, read on both sides
    const seen: Array<{ cursor: string | null; unverified: number; verified: number }> = [];
    for (let k = 0; k < 3; k++) {
      const r = await sweepMirror(w.client, w.stores, { hashBudgetBytes: budget, now: clock });
      expect(r.parity).toBe(true);
      seen.push({ cursor: r.hash_cursor, unverified: r.counts.unverified, verified: r.counts.hash_verified });
    }
    expect(seen).toEqual([{ cursor: w.objs[1].sha, unverified: 3, verified: 2 }, { cursor: w.objs[3].sha, unverified: 3, verified: 2 },
      { cursor: w.objs[0].sha, unverified: 3, verified: 2 }]);   // the third run covers object 4 and wraps to object 0
    const all = await sweepMirror(w.client, w.stores, { now: clock });
    expect(all).toMatchObject({ hash_cursor: null, counts: { hash_verified: 5, unverified: 0 } });
    const none = await sweepMirror(w.client, w.stores, { hashBudgetBytes: 0, now: clock });
    expect(none).toMatchObject({ hash_cursor: null, counts: { hash_verified: 0, unverified: 5, ok: 5 } });   // listing still compared
  });

  it("while S has recovery in progress both jobs are refused before touching either store (runbook section 1 step 3)", async () => {
    const q = (sql: string, a: unknown[]) => w.db.query(sql, a);
    await q(`select set_maintenance(true, 'restore drill', $1, $2)`, [U.stephen, randomUUID()]);
    const runs = (await w.db.query(`select 1 from mirror_parity_runs`)).rows.length; const writes = w.mirror.writes.length;
    w.mirror.files.delete(mirrorPath(w.objs[0].sha));
    await expect(sweepMirror(w.client, w.stores)).rejects.toThrow(/Recovery in progress/);
    await expect(mirrorObject(w.client, w.stores, w.objs[0].sha)).rejects.toThrow(/Recovery in progress/);
    expect(w.mirror.writes.length).toBe(writes);
    expect((await w.db.query(`select 1 from mirror_parity_runs`)).rows.length).toBe(runs);
    await q(`select set_maintenance(false, null, $1, $2)`, [U.stephen, randomUUID()]);
    expect((await sweepMirror(w.client, w.stores, { now: clock })).counts).toMatchObject({ repaired: 1, missing_in_mirror: 1 });
  });
});

describe("copy-on-bind racing the sweeper (no false failure, no false alert)", () => {
  it("the bind's copy lands between the sweeper's listing and its repair: the existing copy is verified, the status stays mirrored, no alert", async () => {
    const w = await world(2);
    await mirrorObject(w.client, w.stores, w.objs[0].sha);
    const late = w.objs[1];   // pending, not listed in the mirror when the sweeper looked
    w.mirror.beforeWrite = async () => {   // copy-on-bind finishes first: the sweeper's put then finds the blob already there
      w.mirror.files.set(mirrorPath(late.sha), { bytes: late.bytes, contentType: "text/plain" });
      await w.db.query(`select record_object_mirror($1, 'mirrored', 'copied from the verified source')`, [late.sha]);
    };
    const r = await sweepMirror(w.client, w.stores, { now: clock });
    expect(r.counts).toMatchObject({ repaired: 1, repair_failed: 0, missing_in_mirror: 1 });
    expect(r.unresolved).toBe(0);
    expect(parityAlert(r)).toBeNull();
    expect((await statusOf(w.db))[late.sha]).toBe("mirrored");
    expect((await w.db.query(`select to_status from object_mirror_log where sha256 = $1`, [late.sha])).rows.map((x) => (x as { to_status: string }).to_status)).not.toContain("failed");
  });
  it("an object bound and copied after the sweeper read the rows is not reported as an orphan", async () => {
    const w = await world(1);
    await mirrorObject(w.client, w.stores, w.objs[0].sha);
    const bytes = bytesOf(99); const s = sha(bytes);
    w.mirror.beforeList = async () => {   // between the sweeper's read of the rows and its listing of the mirror
      await w.db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, $2, 'text/plain', $3, $4)`, [s, bytes.byteLength, `evidence/x/${s}/u`, U.stephen]);
      w.mirror.files.set(mirrorPath(s), { bytes, contentType: "text/plain" });
    };
    const r = await sweepMirror(w.client, w.stores, { now: clock });
    expect(r.orphans).toEqual([]);
    expect(r).toMatchObject({ unresolved: 0, objects: 1 });
    expect(parityAlert(r)).toBeNull();
  });
});

describe("the sweep's own deadline and per-call timeouts (below the 800 s function limit)", () => {
  it("defaults: 700 s deadline, every store call bounded", async () => {
    const { MIRROR_SWEEP_DEADLINE_MS, MIRROR_CALL_TIMEOUT_MS } = await import("@/domain/mirror");
    expect(MIRROR_SWEEP_DEADLINE_MS).toBe(700_000);
    expect(MIRROR_CALL_TIMEOUT_MS).toBeLessThan(MIRROR_SWEEP_DEADLINE_MS);
  });
  it("a store that stalls: at the deadline the sweep stops, records a partial report and it alerts", async () => {
    const w = await world(3);
    for (const x of w.objs) await mirrorObject(w.client, w.stores, x.sha);
    w.mirror.stalled.add(mirrorPath(w.objs[1].sha));
    const before = (await w.db.query(`select 1 from mirror_parity_runs`)).rows.length;
    // a still clock (sm-mediums-a review, flaky once in six runs): the calls before the stalled read cannot use up the deadline
    // under load; only the stalled read waits its 300 ms and meets the deadline
    const r = await sweepMirror(w.client, w.stores, { now: clock, deadlineMs: 300, callTimeoutMs: 60_000, clockMs: () => 0 });
    expect(r).toMatchObject({ stopped: "deadline", parity: false, objects: 3, counts: { hash_verified: 1, unverified: 2 } });
    expect((await w.db.query(`select 1 from mirror_parity_runs`)).rows.length).toBe(before + 1);
    const a = parityAlert(r);
    expect(a).toMatchObject({ source: "mirror-sweeper", severity: "critical" });
    expect(a!.summary).toMatch(/deadline/);
    expect(a!.details).toMatchObject({ stopped: "deadline", unchecked: 2 });
  });
  // REC-AUDIT-005 db-storage-ops-1#7: this case used to fail the whole sweep, with no report and the cursor not advanced, so every
  // object after it was never checked; a read that does not answer is now a finding of its own and the sweep goes on
  it("one read that does not answer within its timeout is an unreadable finding: the sweep goes on, records its report and alerts", async () => {
    const w = await world(2);
    for (const x of w.objs) await mirrorObject(w.client, w.stores, x.sha);
    w.mirror.stalled.add(mirrorPath(w.objs[0].sha));
    const before = (await w.db.query(`select 1 from mirror_parity_runs`)).rows.length;
    const r = await sweepMirror(w.client, w.stores, { now: clock, deadlineMs: 60_000, callTimeoutMs: 50 });
    expect(r).toMatchObject({ parity: false, unresolved: 1, objects: 2,
      counts: { ok: 1, hash_verified: 1, unverified: 1, repaired: 0, repair_failed: 0, mirror_mismatch: 0, mirror_unreadable: 1, missing_in_mirror: 0,
                source_mismatch: 0, source_unreadable: 0 } });   // review round 1: unreadable is its own count, not corrupted bytes
    expect(r.mismatches).toEqual([{ sha256: w.objs[0].sha, side: "mirror", kind: "unreadable", detail: expect.stringMatching(/timed out after 50 ms/), repaired: false }]);
    expect((await statusOf(w.db))[w.objs[0].sha]).toBe("mirrored");
    expect((await w.db.query(`select 1 from mirror_parity_runs`)).rows.length).toBe(before + 1);
    expect(parityAlert(r)).toMatchObject({ source: "mirror-sweeper", severity: "critical" });
  });
  it("a source read that fails is an unreadable finding: the status stays, nothing is repaired or logged for it, the others are checked", async () => {
    const w = await world(2);
    await mirrorObject(w.client, w.stores, w.objs[1].sha);
    w.source.failReads.add(w.objs[0].path);   // object 0 is pending and not in the mirror: a repair would copy it
    const r = await sweepMirror(w.client, w.stores, { now: clock });
    expect(r.mismatches.filter((m) => m.sha256 === w.objs[0].sha).map((m) => [m.side, m.kind, m.repaired]).sort())
      .toEqual([["mirror", "missing", false], ["source", "unreadable", false]]);
    expect(r.mismatches.find((m) => m.kind === "unreadable")!.detail).toMatch(/store unavailable \(503\)/);
    expect(r.counts).toMatchObject({ ok: 1, hash_verified: 1, unverified: 1, repaired: 0, repair_failed: 0, source_mismatch: 0, source_unreadable: 1 });
    expect(r.parity).toBe(false);
    expect(parityAlert(r)).toMatchObject({ source: "mirror-sweeper", severity: "critical" });
    expect((await statusOf(w.db))[w.objs[0].sha]).toBe("pending");
    expect((await w.db.query(`select 1 from object_mirror_log where sha256 = $1`, [w.objs[0].sha])).rows).toEqual([]);
    expect(w.mirror.files.has(mirrorPath(w.objs[0].sha))).toBe(false);
  });
  // pr351-review-lows L-3: supabase-js sets no timeout on a call; a database call that does not answer ends the sweep with an error
  // (the route alerts) in place of holding it past the route's limit
  it("a database call that does not answer within its timeout fails the sweep", async () => {
    const w = await world(1);
    let asked = () => {}; const waiting = new Promise<void>((r) => { asked = r; });
    const client = { ...w.client, rpc: (fn: string, args: Record<string, unknown>) => {
      if (fn !== "mirror_parity_last") return w.client.rpc(fn, args);
      asked(); return new Promise(() => {});
    } } as typeof w.client;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const run = sweepMirror(client, w.stores, { now: clock });
      const seen = run.catch((e: Error) => e.message);
      // the calls before this one get their answers in real time from a database over a network; a sweep that ends early shows its error
      await Promise.race([waiting, seen]);
      await vi.advanceTimersByTimeAsync(MIRROR_DB_CALL_TIMEOUT_MS);
      expect(await seen).toBe(`mirror: the database call mirror_parity_last did not answer within ${MIRROR_DB_CALL_TIMEOUT_MS} ms`);
    } finally { vi.useRealTimers(); }
  });
  // pr351-review-lows L-3: the orphan re-check is one database call per mirror copy; it stops at the deadline, and the copies not
  // re-checked are counted unchecked, never reported as orphans
  it("the orphan re-check stops at the deadline: the rest are unchecked, not orphans; the report is recorded", async () => {
    const w = await world(1);
    const extra = [1001, 1002, 1003].map((i) => mirrorPath(sha(bytesOf(i))));
    for (const [i, p] of extra.entries()) w.mirror.files.set(p, { bytes: bytesOf(1001 + i), contentType: "text/plain" });
    let t = 0; let rechecks = 0;
    const client = { ...w.client, rpc: (fn: string, args: Record<string, unknown>) => {
      if (fn === "mirror_objects" && args.p_only) { rechecks++; t = 1_000; }   // the first re-check uses up the time left
      return w.client.rpc(fn, args);
    } } as typeof w.client;
    const r = await sweepMirror(client, w.stores, { now: clock, deadlineMs: 500, clockMs: () => t });
    expect(rechecks).toBe(1);
    expect(r).toMatchObject({ parity: false, stopped: "deadline", unchecked: 1 + 2, orphans: [extra.sort()[0]], counts: { unverified: 1 } });
    expect((await w.db.query(`select 1 from mirror_parity_runs`)).rows).toHaveLength(1);
  });
  // pr348-review-lows L-3: a listing failure still fails the sweep (the route alerts and answers 500), and the run is recorded
  it("a listing that does not finish before the deadline fails the sweep and records a run that checked nothing", async () => {
    const w = await world(1);
    w.mirror.stallList = true;
    await expect(sweepMirror(w.client, w.stores, { now: clock, deadlineMs: 100, callTimeoutMs: 60_000 })).rejects.toThrow(/listing did not finish within the deadline/);
    const runs = (await w.db.query<{ parity: boolean; unresolved: number; hash_cursor: string | null; report: ParityReport }>(`select parity, unresolved, hash_cursor, report from mirror_parity_runs`)).rows;
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ parity: false, unresolved: 0, hash_cursor: null,
      report: { stopped: "listing", unchecked: 1, error: "mirror sweep: the listing did not finish within the deadline", counts: { unverified: 1, ok: 0 } } });
    expect((await statusOf(w.db))[w.objs[0].sha]).toBe("pending");   // nothing judged, nothing moved
    expect(parityAlert(runs[0].report)?.summary).toBe("the mirror parity sweep stopped because a store listing failed, with 1 object unchecked (runbook section 4)");
  });
});
