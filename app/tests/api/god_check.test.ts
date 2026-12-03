// T-GOD02-06 deciding evidence, the check (plan §6 row GOD-03; spec SPEC v0.18 §26 REQ-GOD-06, REQ-GOD-07; ADR-016 point 5; R-56;
// migration 0150): the nightly job GET /api/v1/ops/god-check verifies the GOD record's chain from its first entry against the anchor
// read outside the database (app/installer/god-anchor.mjs): the newest backup manifest's head, or the head a confirmed restore entry
// cites. An altered entry, a removed middle entry and the removal of the newest entries are each found, naming the first entry that
// does not match, and raise the operators' critical alert; a clean run sends a heartbeat. A restore from an older backup appends a
// restore entry that the anchor confirms when its manifest is in the store and records the head it follows; every restore entry is
// checked whatever its time, and one that is not confirmed is a break at that entry, also after later backups (review round 1, H1).
// The anchor never moves back on the database's word alone: a backup made after the one a confirmed restore cites, up to the first
// whose head reaches the restore entry, must record a head the record holds, or the check reports a warning an operator must see
// (source restore, reason restore_below_backup) on every run, also after later backups; a forged restore entry citing an older
// backup still in the store is found this way (security review S1). A newest backup whose manifest cannot be read or records no head
// is passed over to the newest that records one, with a warning (M1). The job answers 500 on a break, a warning, or a check that
// could not run, which raises a critical alert (L3). The tampers are each found by the four checkers, naming the first bad entry:
// the job, the installer's diagnostics, the GOD record export's manifest and the complete archive's (M3). The route is behind the
// shared job gate: no secret 401, a service credential 403 `[job:scheduler_only]` (the usable run_job act that opens it to an
// identity is T-GOD02-04's, not built: only the refusal is tested here). Security-sensitive: reviewed at high effort.
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
/** The Blob store the route reads: none (no Blob token) unless a test sets one. */
const blob = vi.hoisted(() => ({ store: null as null | AnchorStore }));
vi.mock("@/db/mirrorStores", async (orig) => ({ ...(await orig<typeof import("@/db/mirrorStores")>()),
  mirrorConfigured: () => blob.store !== null, vercelBlobExportStore: () => blob.store }));
import { transitionClient } from "@/db/server";
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { GET as godCheck } from "@/app/api/v1/ops/god-check/route";
import { GET as godExportRoute } from "@/app/api/v1/god/record/export/route";
import { POST as exportsRoute } from "@/app/api/v1/exports/route";
import { godCheckAlert, resetNewestBackupCache, runGodCheck, type GodCheckRun } from "@/ops/godRecord";
import type { Alert } from "@/ops/alerts";
import { headIdentity } from "@/ops/journal";
import { RESTORE_STATEMENT, ZERO_SHA256, checkGodRecord, chooseAnchor, manifestHead, newestBackup, restoreBelowBackup, snapshotGodHead,
  supabaseIdentity, type AnchorStore, type CheckResult, type GodHead, type RestoreEntry } from "../../installer/god-anchor.mjs";
import { diagnose } from "../../installer/diagnostics.mjs";
import { PRIVILEGE_CATALOG } from "../privilege-catalog";
import { RELEASE_MIGRATIONS } from "../installer/_installed";

const SECRET = "a-scheduler-secret-of-32-characters!";
const IDENTITY = "0123456789abcdef";
const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
const get = (bearer?: string) => new Request("http://test.local/api/v1/ops/god-check", { headers: bearer ? { authorization: `Bearer ${bearer}` } : {} });
const post = (url: string, body: unknown) => new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** The Blob store as the anchor reads it, in memory: manifests by path. */
class MemoryStore implements AnchorStore {
  files = new Map<string, Uint8Array>();
  async *list(prefix: string) { for (const path of [...this.files.keys()].sort()) if (path.startsWith(prefix)) yield { path }; }
  async read(path: string) { return this.files.get(path) ?? null; }
  /** A backup's manifest recording `head`; answers its name and its manifest's SHA-256. */
  backup(id: string, head: GodHead | null, identity = IDENTITY) {
    const bytes = new TextEncoder().encode(JSON.stringify({ format: "cyberos/export/v1", export_id: id, god_record: head === null ? undefined : { head } }));
    this.files.set(`exports/${identity}/${id}/manifest.json`, bytes);
    return { name: `${identity}/${id}`, sha256: sha(bytes) };
  }
}
/** The check's answer when it ran (not "could not run"). */
const ran = (r: GodCheckRun): CheckResult => { if (!("head" in r)) throw new Error(`the check did not run: ${r.could_not_run}`); return r; };
/** A fake notifier that keeps what it is told. */
const notifier = () => { const sent: Alert[] = []; return { sent, notify: async (a: Alert) => { sent.push(a); } }; };

const q = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => state.db!.query<T>(sql, params);
const headNow = async (): Promise<GodHead> => {
  const r = (await q<{ seq: string; entry_sha256: string }>(`select seq, entry_sha256 from god_record_head()`)).rows[0];
  return { seq: Number(r.seq), entry_sha256: r.entry_sha256 };
};
const entryAt = async (seq: number): Promise<GodHead> => ({ seq, entry_sha256: (await q<{ e: string }>(`select entry_sha256 as e from god_record where seq = $1`, [seq])).rows[0].e });
/** Runs `fn` in a transaction that is rolled back, after `change`: a direct change by the database's owner with the record's
 *  append-only trigger disabled, which nothing prevents and the chain finds (R-56), or a restore (record_god_restore). */
const OFF = `alter table god_record disable trigger god_record_no_change;`;
const ON = `alter table god_record enable always trigger god_record_no_change;`;
async function tampered<T>(change: string, fn: () => Promise<T>): Promise<T> {
  await q("begin");
  try { await state.db!.exec(`${OFF} ${change}; ${ON}`); return await fn(); }
  finally { await q("rollback"); }
}
const check = (store: AnchorStore | null) => runGodCheck(transitionClient() as never, notifier(), { store, identity: store ? IDENTITY : null });
/** The installer's client over the same database (QueryDb). */
const installerDb = { query: (sql: string, params?: unknown[]) => q(sql, params) };

let credential: string;
beforeAll(async () => {
  await boot();
  // entries: grants and revocations through the record's writer, as the holding's functions write them
  for (const [kind, who] of [["grant", U.demo], ["revocation", U.demo], ["grant", U.outsider], ["revocation", U.outsider], ["grant", U.demo]] as const)
    await q(`select append_god_entry($1, jsonb_build_object('holder_id', $2::text, 'holder_kind', 'person'))`, [kind, who]);
  const r = await res(register(post("/api/v1/admin/identities", { name: "check agent", answerableUserId: U.stephen, unattended: true,
    expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: randomUUID() })));
  credential = r.body.credential;
  expect((await res(grants(post("/api/v1/admin/god/grants", { userId: r.body.identity_id, standingStatement: "Standing statement of the check agent.", requestId: randomUUID() })))).status).toBe(201);
}, 120_000);
afterEach(() => { delete process.env.CRON_SECRET; vi.restoreAllMocks(); });

describe("the route behind the shared job gate (ADR-016 point 1a)", () => {
  it("no secret 401 and a wrong one 401: nothing checked", async () => {
    process.env.CRON_SECRET = SECRET;
    as(null);
    try {
      expect((await res(godCheck(get()))).status).toBe(401);
      expect((await res(godCheck(get("not-the-secret-but-long-enough")))).status).toBe(401);
      delete process.env.CRON_SECRET;
      expect((await res(godCheck(get(SECRET)))).status).toBe(401);   // no secret configured: closed
    } finally { as(U.stephen); }
  });
  it("a service identity holding GOD is refused 403 [job:scheduler_only]", async () => {
    process.env.CRON_SECRET = SECRET;
    as(null);
    try {
      expect(await res(godCheck(get(credential)))).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "job:scheduler_only" } });
    } finally { as(U.stephen); }
  });
  it("the scheduler runs it: 200 with the head and a heartbeat; an altered entry answers 500 naming it, with the critical alert logged", async () => {
    process.env.CRON_SECRET = SECRET;
    const logged = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    as(null);
    try {
      const ok = await res(godCheck(get(SECRET)));
      expect(ok).toMatchObject({ status: 200, body: { ok: true, head: await headNow(), anchor: null, anchor_source: "none", first_bad_seq: null, alerted: false } });
      const bad = await tampered(`update god_record set statement = 'altered' where seq = 2`, async () => res(godCheck(get(SECRET))));
      expect(bad).toMatchObject({ status: 500, body: { ok: false, first_bad_seq: 2, reason: "chain", alerted: true } });
      const lines = [...logged.mock.calls, ...errors.mock.calls].map((c) => c.map(String).join(" ")).join("\n");
      expect(lines).toMatch(/god-check/);
      expect(lines).toMatch(/broken at entry 2/);
    } finally { as(U.stephen); }
  });
});

describe("the chain against the newest backup's head (AC-GOD-03 check part; R-56)", () => {
  it("clean: verified against the backup, a heartbeat naming the head and the anchor", async () => {
    const store = new MemoryStore();
    const head = await headNow();
    const b = store.backup("20260101T000000000Z", head);
    const r = await check(store);
    expect(r).toMatchObject({ ok: true, head, anchor: head, anchor_source: "backup", backup: b.name, first_bad_seq: null, reason: null, alerted: false });
    expect(godCheckAlert(ran(r), "2026-01-01T00:00:00.000Z", true)).toMatchObject({ source: "god-check", severity: "info", summary: expect.stringMatching(/^heartbeat: GOD record verified, head seq \d+; anchor backup /) });
  });
  it("an altered entry is found and named, and the critical alert is raised", async () => {
    const store = new MemoryStore(); store.backup("20260101T000000000Z", await headNow());
    const n = notifier();
    const r = await tampered(`update god_record set holder_id = '${U.pending}' where seq = 3`,
      () => runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY }));
    expect(r).toMatchObject({ ok: false, first_bad_seq: 3, reason: "chain", alerted: true });
    expect(n.sent).toEqual([expect.objectContaining({ source: "god-check", severity: "critical", summary: expect.stringMatching(/broken at entry 3 \(an entry changed, removed or missing/) })]);
  });
  it("a removed middle entry is found at its place", async () => {
    const store = new MemoryStore(); store.backup("20260101T000000000Z", await headNow());
    const r = await tampered(`delete from god_record where seq = 3`, () => check(store));
    expect(r).toMatchObject({ ok: false, first_bad_seq: 3, reason: "chain" });
  });
  it("the newest two entries removed are found against the backup's head, and are not without a backup (R-56)", async () => {
    const store = new MemoryStore(); const head = await headNow(); store.backup("20260101T000000000Z", head);
    const r = await tampered(`delete from god_record where seq > ${head.seq - 2}`, async () => [await check(store), await check(null)] as const);
    expect(r[0]).toMatchObject({ ok: false, first_bad_seq: head.seq - 1, reason: "chain", head: { seq: head.seq - 2 } });
    expect(r[1]).toMatchObject({ ok: true, anchor_source: "none" });
    expect(godCheckAlert(ran(r[1]), "2026-01-01T00:00:00.000Z", false).summary).toMatch(/no backup store, so the removal of the newest entries is not checked/);
  });
  it("the newest backup is the anchor, by its export id: an older backup's head does not hide a removal after the newer one", async () => {
    const store = new MemoryStore(); const head = await headNow();
    store.backup("20260101T000000000Z", await entryAt(2));
    store.backup("20260102T000000000Z", head);
    store.backup("20260101T120000000Z", await entryAt(3));
    store.files.set(`exports/${IDENTITY}/20260103T000000000Z/tables/users.ndjson`, new Uint8Array([1]));   // no manifest: not a backup
    store.backup("20260109T000000000Z", head, "fedcba9876543210");   // another installation's
    expect(await newestBackup(store, IDENTITY)).toMatchObject({ name: `${IDENTITY}/20260102T000000000Z`, head, passed_over: [] });
    const r = await tampered(`delete from god_record where seq = ${head.seq}`, () => check(store));
    expect(r).toMatchObject({ ok: false, first_bad_seq: head.seq });
  });
});

describe("a restore and its entry (REQ-GOD-06 kind restore; REQ-GOD-07)", () => {
  /** Restores to the record as it was at `at` (the entries after it removed), then appends the restore entry citing `cite`. */
  const restoreTo = (at: GodHead, cite: { name: string; sha256: string }, citeHead: GodHead = at) =>
    `delete from god_record where seq > ${at.seq};
     select record_god_restore('${cite.name}', '${cite.sha256}', ${citeHead.seq}, '${citeHead.entry_sha256}');`;

  it("a restore from an older backup appends an entry the anchor confirms: the chain passes, anchored at that backup's head, with the warning that a later backup records entries the record no longer holds", async () => {
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    const older = store.backup("20260101T000000000Z", at);
    const newest = store.backup("20260102T000000000Z", head);
    const r = await tampered(restoreTo(at, older), async () => {
      const entry = (await q<{ seq: string; statement: string; cites_seq: string; subject_sha256: string; prev_sha256: string }>(`select * from god_record where entry_kind = 'restore'`)).rows;
      expect(entry).toEqual([expect.objectContaining({ seq: 3, cites_seq: 2, subject_sha256: older.sha256, prev_sha256: at.entry_sha256,
        statement: `Restored from the backup ${older.name} (manifest SHA-256 ${older.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).` })]);
      expect(entry[0].statement).toMatch(RESTORE_STATEMENT);
      return [await check(store), await checkGodRecord(installerDb, { store, identity: IDENTITY })] as const;
    });
    expect(r[0]).toMatchObject({ ok: true, anchor: at, anchor_source: "restore", backup: older.name, head: { seq: 3 }, alerted: true,
      warnings: [{ source: "restore", reason: "restore_below_backup", restores: [{ restore_seq: 3, backup: older.name, later_checked: 1,
        differences: [{ backup: newest.name, head, first_bad_seq: expect.any(Number), reason: "chain" }] }] }] });
    const { alerted: _a, ...job } = r[0];
    expect(r[1]).toEqual(job);   // the installer's diagnostics read the same answer
  });
  it("a forged later restore entry (the newest entries removed, an older backup still in the store cited) is a warning, never a heartbeat; the route answers 500", async () => {
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    const older = store.backup("20260101T000000000Z", at);
    const middle = store.backup("20260101T120000000Z", await entryAt(3));
    store.backup("20260102T000000000Z", head);
    const n = notifier();
    const r = await tampered(restoreTo(at, older), () => runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY }));
    // the backups after the cited one are held against the record up to the first whose head reaches the restore entry (3): the
    // middle one, whose entry 3 is not the restore entry
    expect(r).toMatchObject({ ok: true, anchor_source: "restore", alerted: true, warnings: [{ source: "restore", reason: "restore_below_backup",
      restores: [{ restore_seq: 3, later_checked: 1, differences: [{ backup: middle.name, head: await entryAt(3), first_bad_seq: 3, reason: "chain" }] }] }] });
    expect(n.sent).toEqual([expect.objectContaining({ source: "god-check", severity: "warning",
      summary: expect.stringMatching(/restore_below_backup: the restore entry 3 \(from the backup [0-9a-f]+\/20260101T000000000Z\): 1 of 1 backups made after that backup record entries the record no longer holds/),
      details: expect.objectContaining({ warnings: [expect.objectContaining({ source: "restore", reason: "restore_below_backup" })] }) })]);
    expect(n.sent[0].summary).not.toMatch(/heartbeat/);
    // the route, over the Blob store of the installation's identity: the scheduler's run answers 500 with the warning
    const url = "https://abcdefghijklmnopqrst.supabase.co"; const id = headIdentity(url); const urlBefore = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const routeStore = new MemoryStore();
    const routeOlder = routeStore.backup("20260101T000000000Z", at, id);
    routeStore.backup("20260102T000000000Z", head, id);
    process.env.CRON_SECRET = SECRET; process.env.NEXT_PUBLIC_SUPABASE_URL = url; blob.store = routeStore;
    vi.spyOn(console, "error").mockImplementation(() => undefined); vi.spyOn(console, "info").mockImplementation(() => undefined);
    as(null);
    try {
      const routeAnswer = await tampered(restoreTo(at, routeOlder), async () => res(godCheck(get(SECRET))));
      expect(routeAnswer).toMatchObject({ status: 500, body: { ok: true, anchor_source: "restore", alerted: true, warnings: [{ source: "restore", reason: "restore_below_backup" }] } });
    } finally {
      as(U.stephen); blob.store = null;
      if (urlBefore === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = urlBefore;
    }
    // the installer's diagnostics do not pass it either
    const diag = await tampered(restoreTo(at, older), () => checkGodRecord(installerDb, { store, identity: IDENTITY }));
    expect(diag).toMatchObject({ ok: true, warnings: [{ reason: "restore_below_backup" }] });
  });
  it("a later manifest that cannot be read, or records no head, is a difference; a newest backup recording no head is passed over with its own warning", async () => {
    const store = new MemoryStore(); const at = await entryAt(2);
    const older = store.backup("20260101T000000000Z", at);
    const unreadable = `${IDENTITY}/20260101T120000000Z`;
    store.files.set(`exports/${unreadable}/manifest.json`, new TextEncoder().encode("{not json"));
    const headless = store.backup("20260102T000000000Z", null);
    const r = await tampered(restoreTo(at, older), () => check(store));
    expect(r).toMatchObject({ ok: true, anchor_source: "restore", anchor: at, warnings: [
      { source: "backup", reason: "newest_backup_unusable", newest_backup: headless.name, anchor_backup: null,
        passed_over: [{ name: headless.name, reason: "no_head" }, { name: unreadable, reason: "unreadable" }] },
      { source: "restore", reason: "restore_below_backup", restores: [{ restore_seq: 3, later_checked: 2, differences: [
        { backup: unreadable, head: null, first_bad_seq: null, reason: "unreadable" }, { backup: headless.name, head: null, first_bad_seq: null, reason: "no_head" }] }] }] });
  });
  it("a forged restore entry is a break at that entry: its manifest missing, another manifest's digest, or a manifest recording another head", async () => {
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    store.backup("20260102T000000000Z", head);
    const other = store.backup("20260101T000000000Z", await entryAt(1));
    const cases: Array<[string, string]> = [
      ["missing", restoreTo(at, { name: `${IDENTITY}/20251231T000000000Z`, sha256: "b".repeat(64) })],
      ["another digest", restoreTo(at, { name: other.name, sha256: "c".repeat(64) })],
      ["another head", restoreTo(at, other)],
    ];
    for (const [what, change] of cases) {
      const n = notifier();
      const r = await tampered(change, () => runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY }));
      expect(r, what).toMatchObject({ ok: false, first_bad_seq: 3, reason: "restore_unconfirmed", anchor_source: "backup" });
      expect(n.sent[0], what).toMatchObject({ severity: "critical", summary: expect.stringMatching(/a restore entry whose backup manifest is missing or records another head/) });
    }
  });
  it("record_god_restore refuses a head that is not the record's, and no client or service role may call it", async () => {
    const head = await headNow();
    await expect(q(`select record_god_restore('${IDENTITY}/20260101T000000000Z', '${"d".repeat(64)}', ${head.seq - 1}, '${head.entry_sha256}')`)).rejects.toThrow(/ERR_CONFLICT/);
    await expect(q(`select record_god_restore('bad name', '${"d".repeat(64)}', ${head.seq}, '${head.entry_sha256}')`)).rejects.toThrow(/ERR_UNPROCESSABLE/);
    for (const role of ["anon", "authenticated", "service_role"])
      expect((await q<{ ok: boolean }>(`select has_function_privilege($1, 'public.record_god_restore(text, text, bigint, text)', 'EXECUTE') as ok`, [role])).rows[0].ok, role).toBe(false);
  });
  it("once a backup is made after the restore, its head is the anchor, and the backup the restore went below still raises the warning on every run", async () => {
    const store = new MemoryStore(); const at = await entryAt(2); const head = await headNow();
    const older = store.backup("20260101T000000000Z", at);
    const below = store.backup("20260102T000000000Z", head);
    const r = await tampered(restoreTo(at, older), async () => {
      const after = await headNow();
      const newer = store.backup("29990101T000000000Z", after);
      const n = notifier();
      const ok = await runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY });
      const again = await check(store);
      const removed = await (async () => { await state.db!.exec(`${OFF} delete from god_record where seq = ${after.seq}; ${ON}`); return check(store); })();
      return { ok, again, removed, newer, after, sent: n.sent };
    });
    expect(r.ok).toMatchObject({ ok: true, anchor_source: "backup", backup: r.newer.name, anchor: r.after, alerted: true,
      warnings: [{ source: "restore", reason: "restore_below_backup", restores: [{ restore_seq: 3, backup: older.name, later_checked: 1,
        differences: [{ backup: below.name, head, reason: "chain" }] }] }] });
    expect(r.sent).toEqual([expect.objectContaining({ severity: "warning" })]);
    expect(r.again).toMatchObject({ ok: true, warnings: [{ reason: "restore_below_backup" }] });
    expect(r.removed).toMatchObject({ ok: false, first_bad_seq: r.after.seq, reason: "chain" });
  });
  // the reviewer's case A (review round 1, H1): a forged restore entry stays a break after a later backup
  it("a forged restore entry citing a manifest the store does not hold stays a break at that entry after a later backup", async () => {
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    store.backup("20260102T000000000Z", head);
    const r = await tampered(restoreTo(at, { name: `${IDENTITY}/20200101T000000000Z`, sha256: "b".repeat(64) }), async () => {
      const before = await check(store);
      store.backup("29990101T000000000Z", await headNow());   // the next 30-minute backup, after the forged entry
      const n = notifier();
      const after = await runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY });
      return { before, after, sent: n.sent };
    });
    expect(r.before).toMatchObject({ ok: false, first_bad_seq: 3, reason: "restore_unconfirmed" });
    expect(r.after).toMatchObject({ ok: false, first_bad_seq: 3, reason: "restore_unconfirmed", anchor_source: "backup", backup: `${IDENTITY}/29990101T000000000Z`, alerted: true });
    expect(r.sent).toEqual([expect.objectContaining({ severity: "critical", summary: expect.stringMatching(/broken at entry 3 \(a restore entry whose backup manifest is missing/) })]);
  });
  // the reviewer's case B (review round 1, H1): the warning persists after a later backup
  it("a confirmed restore below a backup made after the one it cites still warns after a later backup; the route answers 500", async () => {
    const url = "https://abcdefghijklmnopqrst.supabase.co"; const id = headIdentity(url); const urlBefore = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    const older = store.backup("20260101T000000000Z", at, id); store.backup("20260102T000000000Z", head, id);
    process.env.CRON_SECRET = SECRET; process.env.NEXT_PUBLIC_SUPABASE_URL = url; blob.store = store;
    vi.spyOn(console, "error").mockImplementation(() => undefined); vi.spyOn(console, "info").mockImplementation(() => undefined);
    as(null);
    try {
      const r = await tampered(restoreTo(at, older), async () => {
        const before = await res(godCheck(get(SECRET)));
        store.backup("29990101T000000000Z", await headNow(), id);
        const after = await res(godCheck(get(SECRET)));
        return { before, after };
      });
      expect(r.before).toMatchObject({ status: 500, body: { ok: true, anchor_source: "restore", warnings: [{ reason: "restore_below_backup" }] } });
      expect(r.after).toMatchObject({ status: 500, body: { ok: true, anchor_source: "backup", backup: `${id}/29990101T000000000Z`, alerted: true,
        warnings: [{ reason: "restore_below_backup", restores: [{ restore_seq: 3, differences: [{ backup: `${id}/20260102T000000000Z`, reason: "chain" }] }] }] } });
    } finally {
      as(U.stephen); blob.store = null;
      if (urlBefore === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = urlBefore;
    }
  });
  it("a restore from the newest backup, and backups after it that hold the restore entry, raise no warning", async () => {
    const store = new MemoryStore(); const head = await headNow();
    const newest = store.backup("20260102T000000000Z", head);
    const r = await tampered(`select record_god_restore('${newest.name}', '${newest.sha256}', ${head.seq}, '${head.entry_sha256}')`, async () => {
      const first = await check(store);
      store.backup("29990101T000000000Z", await headNow());
      return [first, await check(store)] as const;
    });
    expect(r[0]).toMatchObject({ ok: true, anchor_source: "restore", anchor: head, alerted: false });
    expect(r[0]).not.toHaveProperty("warnings");
    expect(r[1]).toMatchObject({ ok: true, anchor_source: "backup", alerted: false });
    expect(r[1]).not.toHaveProperty("warnings");
  });
});

describe("a newest backup that cannot be used (review round 1, M1)", () => {
  it("a newest manifest that cannot be read: the check walks back to the newest backup that records a head, warns, and the job answers 500", async () => {
    const url = "https://abcdefghijklmnopqrst.supabase.co"; const id = headIdentity(url); const urlBefore = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const store = new MemoryStore(); const head = await headNow();
    const good = store.backup("20260101T000000000Z", head, id);
    store.files.set(`exports/${id}/20260102T000000000Z/manifest.json`, new TextEncoder().encode("{not json"));
    const n = notifier();
    const r = await runGodCheck(transitionClient() as never, n, { store, identity: id });
    expect(r).toMatchObject({ ok: true, anchor: head, anchor_source: "backup", backup: good.name, alerted: true,
      warnings: [{ source: "backup", reason: "newest_backup_unusable", newest_backup: `${id}/20260102T000000000Z`, anchor_backup: good.name,
        passed_over: [{ name: `${id}/20260102T000000000Z`, reason: "unreadable" }] }] });
    expect(n.sent).toEqual([expect.objectContaining({ severity: "warning",
      summary: expect.stringMatching(new RegExp(`newest_backup_unusable: the newest backup ${id}/20260102T000000000Z's manifest cannot be read; the check is anchored at the older backup ${good.name} \\(entry ${head.seq}\\)`)) })]);
    // the anchor it walked back to still finds the newest entry removed
    expect(await tampered(`delete from god_record where seq = ${head.seq}`, () => runGodCheck(transitionClient() as never, notifier(), { store, identity: id })))
      .toMatchObject({ ok: false, first_bad_seq: head.seq, backup: good.name });
    process.env.CRON_SECRET = SECRET; process.env.NEXT_PUBLIC_SUPABASE_URL = url; blob.store = store;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    as(null);
    try {
      expect(await res(godCheck(get(SECRET)))).toMatchObject({ status: 500, body: { ok: true, warnings: [{ reason: "newest_backup_unusable" }] } });
    } finally {
      as(U.stephen); blob.store = null;
      if (urlBefore === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = urlBefore;
    }
  });
  it("a newest manifest that records no head: the same, never an info heartbeat; with no backup recording a head there is no anchor, and still a warning", async () => {
    const store = new MemoryStore(); const head = await headNow();
    const good = store.backup("20260101T000000000Z", head);
    const headless = store.backup("20260102T000000000Z", null);
    const n = notifier();
    const r = await runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY });
    expect(r).toMatchObject({ ok: true, anchor: head, backup: good.name, warnings: [{ reason: "newest_backup_unusable", anchor_backup: good.name, passed_over: [{ name: headless.name, reason: "no_head" }] }] });
    expect(n.sent[0]).toMatchObject({ severity: "warning", summary: expect.stringMatching(/records no GOD record head; the check is anchored at the older backup/) });
    const none = new MemoryStore(); none.backup("20260101T000000000Z", null); none.backup("20260102T000000000Z", null);
    const n2 = notifier();
    const r2 = await runGodCheck(transitionClient() as never, n2, { store: none, identity: IDENTITY });
    expect(r2).toMatchObject({ ok: true, anchor: null, anchor_source: "none", warnings: [{ reason: "newest_backup_unusable", anchor_backup: null,
      passed_over: [{ reason: "no_head" }, { reason: "no_head" }] }] });
    expect(n2.sent[0]).toMatchObject({ severity: "warning", summary: expect.stringMatching(/the check is anchored at no backup, so the removal of the newest entries is not checked/) });
    // the installer's diagnostics read the same warnings
    expect(await checkGodRecord(installerDb, { store: none, identity: IDENTITY })).toMatchObject({ ok: true, warnings: [{ reason: "newest_backup_unusable" }] });
  });
});

describe("a check that could not run (review round 1, L3)", () => {
  it("a store that fails, or a database that fails, sends a critical alert that the check could not run, and the route answers 500", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken: AnchorStore = { list: () => ({ [Symbol.asyncIterator]: () => ({ next: async () => { throw new Error("store unreachable"); } }) }), read: async () => null };
    const n = notifier();
    const r = await runGodCheck(transitionClient() as never, n, { store: broken, identity: IDENTITY });
    expect(r).toEqual({ ok: false, could_not_run: "store unreachable", alerted: true });
    expect(n.sent).toEqual([expect.objectContaining({ source: "god-check", severity: "critical", summary: "the GOD record check could not run: store unreachable" })]);
    const down = { rpc: async () => ({ data: null, error: { message: "connection refused", code: "08006" } }) };
    const n2 = notifier();
    const r2 = await runGodCheck(down as never, n2, { store: null, identity: null });
    expect(r2).toMatchObject({ ok: false, could_not_run: expect.any(String), alerted: true });
    expect(n2.sent[0]).toMatchObject({ severity: "critical", summary: expect.stringMatching(/^the GOD record check could not run: /) });
    expect(err).toHaveBeenCalled();
    // the route: 500 with the answer
    const url = "https://abcdefghijklmnopqrst.supabase.co"; const urlBefore = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.CRON_SECRET = SECRET; process.env.NEXT_PUBLIC_SUPABASE_URL = url; blob.store = broken;
    as(null);
    try {
      expect(await res(godCheck(get(SECRET)))).toMatchObject({ status: 500, body: { ok: false, could_not_run: "store unreachable", alerted: true } });
    } finally {
      as(U.stephen); blob.store = null;
      if (urlBefore === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = urlBefore;
    }
  });
});

describe("the anchor's reading (app/installer/god-anchor.mjs)", () => {
  const entry = (o: Partial<RestoreEntry>): RestoreEntry => ({ seq: 3, occurred_at: "2026-06-01T00:00:00.000Z", statement: null, subject_sha256: null, cites_seq: 2, prev_sha256: "e".repeat(64), ...o });
  it("every restore entry is read, whatever its time: one older than the newest backup and not confirmed is a break; without a store nothing is read", async () => {
    const store = new MemoryStore(); const b = store.backup("20260701T000000000Z", { seq: 5, entry_sha256: "f".repeat(64) });
    const backup = await newestBackup(store, IDENTITY);
    expect(await chooseAnchor({ store, backup, restores: [entry({})] })).toEqual({ anchor: { seq: 5, entry_sha256: "f".repeat(64) }, source: "backup", backup: b.name,
      restore_break: { seq: 3, reason: "restore_unconfirmed" } });
    expect(await chooseAnchor({ store: null, backup: null, restores: [entry({})] })).toEqual({ anchor: null, source: "none", backup: null, restore_break: null });
    // a confirmed restore older than the newest backup leaves the anchor at that backup; the backups after the one it cites are held
    const at = { seq: 2, entry_sha256: "e".repeat(64) }; const m = store.backup("20260101T000000000Z", at);
    const good = entry({ statement: `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`, subject_sha256: m.sha256 });
    expect(await chooseAnchor({ store, backup, restores: [good] })).toEqual({ anchor: { seq: 5, entry_sha256: "f".repeat(64) }, source: "backup", backup: b.name, restore_break: null,
      below_backup: { restores: [{ restore_seq: 3, backup: m.name, later: [{ name: b.name, head: { seq: 5, entry_sha256: "f".repeat(64) } }] }] } });
    // the first restore entry that is not confirmed is the break, whatever comes after it
    expect((await chooseAnchor({ store, backup, restores: [entry({ seq: 9, cites_seq: 8 }), good, entry({ seq: 7, cites_seq: 6 })] })).restore_break).toEqual({ seq: 7, reason: "restore_unconfirmed" });
  });
  it("restoreBelowBackup answers nothing for an input without a restore below the newest backup", async () => {
    const never = async () => { throw new Error("not called"); };
    expect(await restoreBelowBackup({ anchor: null, source: "none", backup: null, restore_break: null }, never)).toBeNull();
  });
  it("a statement that does not parse, or whose fields disagree with the entry's, is unconfirmed", async () => {
    const store = new MemoryStore(); const at = { seq: 2, entry_sha256: "e".repeat(64) }; const m = store.backup("20260101T000000000Z", at);
    const good = `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`;
    const backup = null;
    expect(await chooseAnchor({ store, backup, restores: [entry({ statement: good, subject_sha256: m.sha256 })] })).toMatchObject({ anchor: at, source: "restore" });
    for (const bad of [entry({ statement: `${good} `, subject_sha256: m.sha256 }), entry({ statement: good, subject_sha256: "0".repeat(64) }),
      entry({ statement: good, subject_sha256: m.sha256, cites_seq: 1 }), entry({ statement: good, subject_sha256: m.sha256, seq: 4 }),
      entry({ statement: good, subject_sha256: m.sha256, prev_sha256: "1".repeat(64) })])
      expect(await chooseAnchor({ store, backup, restores: [bad] })).toMatchObject({ source: "none", restore_break: { seq: bad.seq, reason: "restore_unconfirmed" } });
  });
  it("a manifest's head, and the snapshot's: malformed heads are none; an empty record is 0 with the zero digest", () => {
    expect(manifestHead({ god_record: { head: { seq: 3, entry_sha256: "a".repeat(64) } } })).toEqual({ seq: 3, entry_sha256: "a".repeat(64) });
    for (const m of [null, {}, { god_record: {} }, { god_record: { head: { seq: -1, entry_sha256: "a".repeat(64) } } }, { god_record: { head: { seq: 1, entry_sha256: "A".repeat(64) } } }])
      expect(manifestHead(m)).toBeNull();
    expect(snapshotGodHead({ tables: [{ name: "god_record", columns: [{ name: "seq" }, { name: "entry_sha256" }], rows: [] }] })).toEqual({ seq: 0, entry_sha256: ZERO_SHA256 });
    expect(snapshotGodHead({ tables: [{ name: "god_record", columns: [{ name: "seq" }, { name: "entry_sha256" }], rows: [["2", "b".repeat(64)], ["10", "c".repeat(64)]] }] })).toEqual({ seq: 10, entry_sha256: "c".repeat(64) });
    expect(snapshotGodHead({ tables: [] })).toBeNull();
  });
  it("the installation's identity is the one the backups are stored under (headIdentity)", () => {
    for (const url of ["https://abcdefghijklmnopqrst.supabase.co", "https://ABC.example.test:8443/x"]) expect(supabaseIdentity(url)).toBe(headIdentity(url));
  });
  it("a notifier's failure leaves the check's answer as it is", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await runGodCheck(transitionClient() as never, { notify: async () => { throw new Error("webhook down"); } }, { store: null, identity: null });
    expect(r).toMatchObject({ ok: true, alerted: false, notify_error: "webhook down" });
    expect(err).toHaveBeenCalled();
  });
});

describe("the four checkers find each tamper and name the first bad entry (review round 1, M3)", () => {
  const url = "https://abcdefghijklmnopqrst.supabase.co";
  /** Each checker's answer as {ok, first_bad_seq}: the nightly job's route, the installer's diagnostics, the GOD record export's
   *  manifest and the complete archive's manifest, all against the newest backup in the store. */
  const checkers: Array<[string, (store: MemoryStore, id: string) => Promise<{ ok: boolean; first_bad_seq: number | null }>]> = [
    ["the nightly job", async () => { as(null); try { return (await res(godCheck(get(SECRET)))).body; } finally { as(U.stephen); } }],
    ["the installer's diagnostics", async (store, id) => {
      const d = await diagnose(installerDb, { manifest: { format: "x", version: "1.2.3", schema_version: RELEASE_MIGRATIONS[RELEASE_MIGRATIONS.length - 1].version, files: [] },
        migrations: RELEASE_MIGRATIONS, catalog: PRIVILEGE_CATALOG, values: { FIRST_OWNER_EMAIL: "owner@example.org" }, godStore: store, godIdentity: id });
      expect(d.checks.find((c) => c.name === "GOD record")!.ok).toBe(d.god_record!.ok);
      return d.god_record!;
    }],
    ["the GOD record export's manifest", async () => { as(U.stephen); resetNewestBackupCache(); return (await res(godExportRoute(get()))).body.manifest.god_record; }],
    ["the complete archive's manifest", async () => {
      as(U.stephen); resetNewestBackupCache();
      const r = await res(exportsRoute(post("/api/v1/exports", { kind: "project-archive", scope: { projectId: state.project }, requestId: randomUUID() })));
      expect(r.status).toBe(201);
      return r.body.manifest.god_record;
    }],
  ];
  const tampers: Array<[string, string, (head: GodHead) => string, (head: GodHead) => number]> = [
    ["an altered entry", "entry 2", () => `update god_record set statement = 'altered' where seq = 2`, () => 2],
    ["a removed middle entry", "entry 3", () => `delete from god_record where seq = 3`, () => 3],
    ["the newest two entries removed", "the first removed entry", (h) => `delete from god_record where seq > ${h.seq - 2}`, (h) => h.seq - 1],
  ];
  for (const [what, named, change, first] of tampers)
    for (const [checker, run] of checkers)
      it(`${what}: ${checker} names ${named}`, async () => {
        const id = headIdentity(url); const urlBefore = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const head = await headNow(); const store = new MemoryStore(); store.backup("20260101T000000000Z", head, id);
        process.env.CRON_SECRET = SECRET; process.env.NEXT_PUBLIC_SUPABASE_URL = url; blob.store = store;
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        try {
          const clean = await run(store, id);
          expect(clean, checker).toMatchObject({ ok: true, first_bad_seq: null });
          const r = await tampered(change(head), () => run(store, id));
          expect(r, checker).toMatchObject({ ok: false, first_bad_seq: first(head) });
        } finally {
          blob.store = null; as(U.stephen); resetNewestBackupCache();
          if (urlBefore === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = urlBefore;
        }
      });
});

describe("god_record_check refuses an input it cannot read (review round 1, M3)", () => {
  const call = (p: unknown) => q(`select god_record_check($1::jsonb) as r`, [JSON.stringify(p)]);
  const a = { seq: 1, entry_sha256: "a".repeat(64) };
  it("a bad source, an anchor without a source, a malformed restore break, a malformed backup: each refused, naming what is wrong", async () => {
    await expect(call({ source: "elsewhere", anchor: null })).rejects.toThrow(/ERR_UNPROCESSABLE: the anchor's source is backup, restore or none/);
    await expect(call({ anchor: a })).rejects.toThrow(/ERR_UNPROCESSABLE: an anchor names its source, and the source none names no anchor/);
    await expect(call({ source: "backup", anchor: null })).rejects.toThrow(/ERR_UNPROCESSABLE: an anchor names its source/);
    for (const rb of [{ seq: 0, reason: "restore_unconfirmed" }, { seq: "x", reason: "restore_unconfirmed" }, { seq: 3, reason: "chain" }, { seq: 3 }])
      await expect(call({ source: "none", restore_break: rb }), JSON.stringify(rb)).rejects.toThrow(/ERR_UNPROCESSABLE: a restore break names the restore entry's seq and the reason restore_unconfirmed/);
    for (const backup of ["no-slash", "ABC/20260101T000000000Z", "abc/2026-01-01"])
      await expect(call({ source: "backup", anchor: a, backup }), backup).rejects.toThrow(/ERR_UNPROCESSABLE: a backup is named <identity>\/<export id>/);
    await expect(call({ source: "backup", anchor: { seq: -1, entry_sha256: "a".repeat(64) } })).rejects.toThrow(/ERR_UNPROCESSABLE: an anchor is a seq of 0 or more/);
    await expect(call([])).rejects.toThrow(/ERR_UNPROCESSABLE: the check takes an object/);
    // a well-formed input is read
    expect((await call({ source: "none" })).rows[0]).toMatchObject({ r: { ok: true, anchor_source: "none" } });
  });
});
