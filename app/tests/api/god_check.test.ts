// T-GOD02-06 deciding evidence, the check (plan §6 row GOD-03; spec SPEC v0.18 §26 REQ-GOD-06, REQ-GOD-07; ADR-016 point 5; R-56;
// migration 0150): the nightly job GET /api/v1/ops/god-check verifies the GOD record's chain from its first entry against the anchor
// read outside the database (app/installer/god-anchor.mjs): the newest backup manifest's head, or the head a confirmed restore entry
// cites. An altered entry, a removed middle entry and the removal of the newest entries are each found, naming the first entry that
// does not match, and raise the operators' critical alert; a clean run sends a heartbeat. A restore from an older backup appends a
// restore entry that the anchor confirms when its manifest is in the store and records the head it follows; every restore entry is
// checked whatever its time, and one that is not confirmed is a break at that entry, also after later backups (review round 1, H1).
// Every backup of the installation in the store is held against the record on every run, not only the newest (review round 2, H-A
// and H-B): one whose head the record does not hold is a break (backup_not_contained) unless a confirmed restore explains it (its
// head at or above the restore entry, made after the backup the restore cites), and then a warning (restore_below_backup) on every
// run; no time the database records is read. The retention keeps the backups a restore cites or explains (H-C). The warnings are in
// the manifests of both exports (M-A). A newest backup whose manifest cannot be read or records no head is passed over to the newest
// that records one, with a warning (M1); an older one raises backup_unusable. The job answers 500 on a break, a warning, or a check
// that could not run, which raises a critical alert (L3). The tampers are each found by the four checkers, naming the first bad
// entry: the job, the installer's diagnostics, the GOD record export's manifest and the complete archive's (M3). The route is behind
// the shared job gate: no secret 401, a service credential 403 `[job:scheduler_only]` (the usable run_job act that opens it to an
// identity is T-GOD02-04's, not built: only the refusal is tested here). Review round 3: a restore explains only the backups that do
// not hold its entry (H1, the manifest's god_record.restores); the retention keeps every backup the record does not hold (H2); more
// than 4 backups kept only for a restore raise retention_pinned (M1); a break is named from the backup's own copy of the record, or
// as a bound (M2); manifests from before migration 0150 are skipped and counted (M3). Security-sensitive: reviewed at high effort.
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
import { GOD_RECORD_COLUMNS, READ_CONCURRENCY, RESTORE_STATEMENT, ZERO_SHA256, backupRegression, checkGodRecord, copyChainBreak, copyRows, godCheckInput, listBackups,
  lowestBreak, manifestHead, manifestRestores, mapLimit, prepareBackups, restoreCitation, restoreExplains, snapshotGodHead, snapshotGodRestores,
  supabaseIdentity, warningText, type AnchorStore, type CheckResult, type GodHead, type RestoreEntry } from "../../installer/god-anchor.mjs";
import { exportReportAlert, planRetention, runExport } from "@/domain/export";
import { MemoryExportStore } from "../mirror-fakes";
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
  /** A backup's manifest recording `head` and the restore entries it holds (`restores`, none by default; null records no list, as
   *  a manifest before review round 3); with `records`, its own copy of the record as the god_record table file (seq, entry_sha256,
   *  and prev_sha256 when the rows carry it; with `allColumns`, every column of the record, the others a placeholder), its digest in
   *  the manifest; with `copy`, the record's own rows 1..head as the export writes them (every column's text form, from the snapshot
   *  before any test changed them, HONEST_ROWS), a verified chain ending at `head` (review round 4, M1; round 5, M1: a restore explains
   *  only a backup whose copy is one); with `rows`, those rows of the snapshot as the file. A null head writes no god_record at all (a
   *  manifest from before migration 0150), unless `godRecord` is set, which writes {head: null}. With `held`, the manifest records
   *  `god_record.held` as the 30-minute export does (review round 7, L1); a restore explains only a backup whose manifest records
   *  `held: true` (review round 8, L1). Answers its name and its manifest's SHA-256. */
  backup(id: string, head: GodHead | null, identity = IDENTITY, o: { restores?: GodHead[] | null; records?: Array<GodHead & { prev_sha256?: string }>; allColumns?: boolean;
    copy?: boolean; rows?: GodRows; godRecord?: boolean; held?: boolean } = {}) {
    const tables: unknown[] = [];
    if (o.copy && head && HONEST[head.seq - 1]?.entry_sha256 !== head.entry_sha256) throw new Error("copy: the head is not the record's own entry");
    const full: GodRows | undefined = o.copy && head ? { columns: HONEST_ROWS.columns, rows: HONEST_ROWS.rows.slice(0, head.seq) } : o.rows;
    const withPrev = o.records?.some((r) => r.prev_sha256 !== undefined) ?? false;
    const written: GodRows | undefined = full ?? (o.records && (o.allColumns
      ? { columns: GOD_RECORD_COLUMNS, rows: o.records.map((r) => GOD_RECORD_COLUMNS.map((c) => c === "seq" ? String(r.seq) : c === "entry_sha256" ? r.entry_sha256 : c === "prev_sha256" ? r.prev_sha256 ?? null : "x")) }
      : { columns: ["seq", "entry_sha256", ...(withPrev ? ["prev_sha256"] : [])], rows: o.records.map((r) => withPrev ? [String(r.seq), r.entry_sha256, r.prev_sha256 ?? null] : [String(r.seq), r.entry_sha256]) }));
    if (written) {
      const file = new TextEncoder().encode(written.rows.map((r) => `${JSON.stringify(r)}\n`).join(""));
      this.files.set(`exports/${identity}/${id}/tables/god_record.ndjson`, file);
      tables.push({ name: "god_record", file: "tables/god_record.ndjson", columns: written.columns.map((name) => ({ name })), rows: written.rows.length, sha256: sha(file) });
    }
    const restores = o.restores === undefined ? [] : o.restores;
    const held = o.held === undefined ? {} : { held: o.held };
    const god_record = head === null ? (o.godRecord ? { head: null } : undefined) : restores === null ? { head, ...held } : { head, restores, ...held };
    const bytes = new TextEncoder().encode(JSON.stringify({ format: "cyberos/export/v1", export_id: id, tables, god_record }));
    this.files.set(`exports/${identity}/${id}/manifest.json`, bytes);
    return { name: `${identity}/${id}`, sha256: sha(bytes) };
  }
  /** A backup of the database as it is now, as the export writes it: its head, every restore entry it holds, its own copy of the
   *  record, and `held: true` (the record holds its own head). */
  async now(id: string, identity = IDENTITY) {
    const rows = await godRows();
    const at = (c: string) => rows.columns.indexOf(c);
    const restores = rows.rows.filter((r) => r[at("entry_kind")] === "restore").map((r) => ({ seq: Number(r[at("seq")]), entry_sha256: r[at("entry_sha256")]! }));
    return this.backup(id, await headNow(), identity, { restores, rows, held: true });
  }
}
/** The god_record table of export_snapshot(): its columns' names and its rows as their text forms, as the export writes them. */
type GodRows = { columns: string[]; rows: Array<Array<string | null>> };
const godRows = async (): Promise<GodRows> => {
  const t = (await q<{ t: { columns: Array<{ name: string }>; rows: Array<Array<string | null>> } }>(
    `select t from jsonb_array_elements(export_snapshot() -> 'tables') t where t ->> 'name' = 'god_record'`)).rows[0].t;
  return { columns: t.columns.map((c) => c.name), rows: t.rows };
};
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

/** The record's own entries as they are after beforeAll, before any test changes them (rolled back): a backup's honest copy. */
let HONEST: Array<{ seq: number; entry_sha256: string; prev_sha256: string }> = [];
/** The same entries as the export writes them: every column's text form (review round 5, M1). */
let HONEST_ROWS: GodRows = { columns: [], rows: [] };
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
  HONEST = (await q<{ seq: string; entry_sha256: string; prev_sha256: string }>(`select seq, entry_sha256, prev_sha256 from god_record order by seq`)).rows
    .map((x) => ({ seq: Number(x.seq), entry_sha256: x.entry_sha256, prev_sha256: x.prev_sha256 }));
  HONEST_ROWS = await godRows();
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
    expect(await check(store)).toMatchObject({ ok: true, anchor: head, anchor_source: "backup", backup: `${IDENTITY}/20260102T000000000Z` });
    const r = await tampered(`delete from god_record where seq = ${head.seq}`, () => check(store));
    expect(r).toMatchObject({ ok: false, first_bad_seq: head.seq });
  });
});

/** Restores to the record as it was at `at` (the entries after it removed), then appends the restore entry citing `cite`. */
const restoreTo = (at: GodHead, cite: { name: string; sha256: string }, citeHead: GodHead = at) =>
  `delete from god_record where seq > ${at.seq};
   select record_god_restore('${cite.name}', '${cite.sha256}', ${citeHead.seq}, '${citeHead.entry_sha256}');`;

describe("a restore and its entry (REQ-GOD-06 kind restore; REQ-GOD-07)", () => {
  it("a restore from an older backup appends an entry the anchor confirms: the chain passes, anchored at that backup's head, with the warning that a later backup records entries the record no longer holds", async () => {
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    const older = store.backup("20260101T000000000Z", at);
    const newest = store.backup("20260102T000000000Z", head, IDENTITY, { copy: true, held: true });
    const r = await tampered(restoreTo(at, older), async () => {
      const entry = (await q<{ seq: string; statement: string; cites_seq: string; subject_sha256: string; prev_sha256: string }>(`select * from god_record where entry_kind = 'restore'`)).rows;
      expect(entry).toEqual([expect.objectContaining({ seq: 3, cites_seq: 2, subject_sha256: older.sha256, prev_sha256: at.entry_sha256,
        statement: `Restored from the backup ${older.name} (manifest SHA-256 ${older.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).` })]);
      expect(entry[0].statement).toMatch(RESTORE_STATEMENT);
      return [await check(store), await checkGodRecord(installerDb, { store, identity: IDENTITY })] as const;
    });
    expect(r[0]).toMatchObject({ ok: true, anchor: at, anchor_source: "restore", backup: older.name, head: { seq: 3 }, alerted: true,
      warnings: [{ source: "restore", reason: "restore_below_backup", restores: [{ restore_seq: 3, backup: older.name,
        differences: [{ backup: newest.name, head, first_bad_seq: 3 }] }] }] });
    const { alerted: _a, ...job } = r[0];
    expect(r[1]).toEqual(job);   // the installer's diagnostics read the same answer
  });
  it("a forged later restore entry (the newest entries removed, an older backup still in the store cited) is a warning naming every backup it goes below, never a heartbeat; the route answers 500", async () => {
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    const older = store.backup("20260101T000000000Z", at);
    const middle = store.backup("20260101T120000000Z", await entryAt(3), IDENTITY, { copy: true, held: true });
    const newest = store.backup("20260102T000000000Z", head, IDENTITY, { copy: true, held: true });
    const n = notifier();
    const r = await tampered(restoreTo(at, older), () => runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY }));
    // every backup after the cited one is held against the record: the middle one, whose entry 3 is not the restore entry, and the newest
    expect(r).toMatchObject({ ok: true, anchor_source: "restore", alerted: true, warnings: [{ source: "restore", reason: "restore_below_backup",
      restores: [{ restore_seq: 3, differences: [{ backup: middle.name, head: await entryAt(3), first_bad_seq: 3 }, { backup: newest.name, head, first_bad_seq: 3 }] }] }] });
    expect(n.sent).toEqual([expect.objectContaining({ source: "god-check", severity: "warning",
      summary: expect.stringMatching(/restore_below_backup: the restore entry 3 \(from the backup [0-9a-f]+\/20260101T000000000Z\): 2 backups made after that backup record entries the record no longer holds \([0-9a-f]+\/20260101T120000000Z, [0-9a-f]+\/20260102T000000000Z\)/),
      details: expect.objectContaining({ warnings: [expect.objectContaining({ source: "restore", reason: "restore_below_backup" })] }) })]);
    expect(n.sent[0].summary).not.toMatch(/heartbeat/);
    // the route, over the Blob store of the installation's identity: the scheduler's run answers 500 with the warning
    const url = "https://abcdefghijklmnopqrst.supabase.co"; const id = headIdentity(url); const urlBefore = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const routeStore = new MemoryStore();
    const routeOlder = routeStore.backup("20260101T000000000Z", at, id);
    routeStore.backup("20260102T000000000Z", head, id, { copy: true, held: true });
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
  it("newer backups that cannot be used are passed over with their own warning; older ones, which cannot be held against the record, raise backup_unusable; each named by why", async () => {
    const store = new MemoryStore(); const at = await entryAt(2);
    const older = store.backup("20260101T000000000Z", at);
    const unreadable = `${IDENTITY}/20260101T120000000Z`;
    store.files.set(`exports/${unreadable}/manifest.json`, new TextEncoder().encode("{not json"));
    const headless = store.backup("20260102T000000000Z", null);
    const r = await tampered(restoreTo(at, older), () => check(store));
    expect(r).toMatchObject({ ok: true, anchor_source: "restore", anchor: at, warnings: [
      { source: "backup", reason: "newest_backup_unusable", newest_backup: headless.name, anchor_backup: null,
        passed_over: [{ name: headless.name, reason: "no_head" }, { name: unreadable, reason: "unreadable" }] }] });
    expect(warningText(ran(r).warnings![0], at)).toBe(`newest_backup_unusable: the newest backups passed over: 1 whose manifest cannot be read (${unreadable}) and 1 whose manifest records no GOD record head (${headless.name}); the check is anchored at a restore entry's backup (entry 2)`);
    // the same backups older than one that records a head: backup_unusable, never a heartbeat
    const later = new MemoryStore(); const head = await headNow();
    later.files.set(`exports/${unreadable}/manifest.json`, new TextEncoder().encode("{not json"));
    later.backup("20260101T000000000Z", at); later.backup("20260102T000000000Z", null); const good = later.backup("20260103T000000000Z", head);
    const n = notifier();
    const r2 = await runGodCheck(transitionClient() as never, n, { store: later, identity: IDENTITY });
    expect(r2).toMatchObject({ ok: true, anchor: head, backup: good.name, warnings: [{ source: "backup", reason: "backup_unusable",
      backups: [{ name: headless.name, reason: "no_head" }, { name: unreadable, reason: "unreadable" }] }] });
    expect(n.sent[0]).toMatchObject({ severity: "warning", summary: expect.stringContaining(`backup_unusable: older backups that cannot be held against the record: 1 whose manifest cannot be read (${unreadable}) and 1 whose manifest records no GOD record head (${headless.name})`) });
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
  it("once a backup is made after the restore, its head is the anchor, and the backup the restore went below still raises the warning on every run; the restore entry removed, that backup is a break", async () => {
    const store = new MemoryStore(); const at = await entryAt(2); const head = await headNow();
    const older = store.backup("20260101T000000000Z", at);
    const below = store.backup("20260102T000000000Z", head, IDENTITY, { copy: true, held: true });
    const r = await tampered(restoreTo(at, older), async () => {
      const after = await headNow();
      const newer = await store.now("29990101T000000000Z");   // its copy holds the restore entry: the backups do not go back (round 4, H1)
      const n = notifier();
      const ok = await runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY });
      const again = await check(store);
      const removed = await (async () => { await state.db!.exec(`${OFF} delete from god_record where seq = ${after.seq}; ${ON}`); return check(store); })();
      return { ok, again, removed, newer, after, sent: n.sent };
    });
    expect(r.ok).toMatchObject({ ok: true, anchor_source: "backup", backup: r.newer.name, anchor: r.after, alerted: true,
      warnings: [{ source: "restore", reason: "restore_below_backup", restores: [{ restore_seq: 3, backup: older.name,
        differences: [{ backup: below.name, head, first_bad_seq: 3 }] }] }] });
    expect(r.sent).toEqual([expect.objectContaining({ severity: "warning" })]);
    expect(r.again).toMatchObject({ ok: true, warnings: [{ reason: "restore_below_backup" }] });
    // without the restore entry nothing explains the backups that hold entries the record no longer holds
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
    const older = store.backup("20260101T000000000Z", at, id); store.backup("20260102T000000000Z", head, id, { copy: true, held: true });
    process.env.CRON_SECRET = SECRET; process.env.NEXT_PUBLIC_SUPABASE_URL = url; blob.store = store;
    vi.spyOn(console, "error").mockImplementation(() => undefined); vi.spyOn(console, "info").mockImplementation(() => undefined);
    as(null);
    try {
      const r = await tampered(restoreTo(at, older), async () => {
        const before = await res(godCheck(get(SECRET)));
        await store.now("29990101T000000000Z", id);
        const after = await res(godCheck(get(SECRET)));
        return { before, after };
      });
      expect(r.before).toMatchObject({ status: 500, body: { ok: true, anchor_source: "restore", warnings: [{ reason: "restore_below_backup" }] } });
      expect(r.after).toMatchObject({ status: 500, body: { ok: true, anchor_source: "backup", backup: `${id}/29990101T000000000Z`, alerted: true,
        warnings: [{ reason: "restore_below_backup", restores: [{ restore_seq: 3, differences: [{ backup: `${id}/20260102T000000000Z`, first_bad_seq: 3 }] }] }] } });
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
      summary: expect.stringContaining(`newest_backup_unusable: the newest backups passed over: 1 whose manifest cannot be read (${id}/20260102T000000000Z); the check is anchored at the older backup ${good.name} (entry ${head.seq})`) })]);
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
    expect(n.sent[0]).toMatchObject({ severity: "warning", summary: expect.stringContaining(`1 whose manifest records no GOD record head (${headless.name}); the check is anchored at the older backup ${good.name}`) });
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
  const entry = (o: Partial<RestoreEntry>): RestoreEntry => ({ seq: 3, entry_sha256: "d".repeat(64), statement: null, subject_sha256: null, cites_seq: 2, prev_sha256: "e".repeat(64), ...o });
  /** god_record_uncontained as a set of heads the record does not hold, each named at its own seq. */
  const notHolding = (...heads: GodHead[]) => async (asked: GodHead[]) =>
    asked.filter((h) => heads.some((x) => x.seq === h.seq && x.entry_sha256 === h.entry_sha256)).map((h) => ({ ...h, first_bad_seq: h.seq }));
  const input = async (store: MemoryStore | null, restores: RestoreEntry[], notHeld: GodHead[] = []) =>
    godCheckInput({ store, identity: IDENTITY, backups: store ? await listBackups(store, IDENTITY) : [], restores, uncontained: notHolding(...notHeld),
      firstDifference: async (entries) => entries[entries.length - 1].seq, chainBreak: async () => null });
  it("every restore entry is read, whatever its time: one not confirmed is a break; without a store nothing is read", async () => {
    const store = new MemoryStore(); const b = store.backup("20260701T000000000Z", { seq: 5, entry_sha256: "f".repeat(64) });
    expect(await input(store, [entry({})])).toEqual({ anchor: { seq: 5, entry_sha256: "f".repeat(64) }, source: "backup", backup: b.name,
      restore_break: { seq: 3, reason: "restore_unconfirmed" } });
    expect(await input(null, [entry({})])).toEqual({ anchor: null, source: "none", backup: null, restore_break: null });
    // the first restore entry that is not confirmed is the break, whatever comes after it
    const at = { seq: 2, entry_sha256: "e".repeat(64) }; const m = store.backup("20260101T000000000Z", at);
    const good = entry({ statement: `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`, subject_sha256: m.sha256 });
    expect((await input(store, [entry({ seq: 9, cites_seq: 8 }), good, entry({ seq: 7, cites_seq: 6 })])).restore_break).toEqual({ seq: 7, reason: "restore_unconfirmed" });
  });
  it("every backup is held against the record: one the record does not hold is a break at the lowest first entry, unless a confirmed restore explains it", async () => {
    const store = new MemoryStore(); const at = { seq: 2, entry_sha256: "e".repeat(64) };
    const m = store.backup("20260101T000000000Z", at);
    const old = { seq: 1, entry_sha256: "a".repeat(64) }; const o = store.backup("20251201T000000000Z", old);   // made before the cited backup
    // the later backup's own copy: a chain holding both earlier heads, not the restore entry (3, "d..."), ending at its head
    const later = { seq: 5, entry_sha256: "f".repeat(64) };
    const digests = ["a", "e", "1", "2", "f"].map((c) => c.repeat(64));
    const l = store.backup("20260701T000000000Z", later, IDENTITY, { allColumns: true, held: true, records: digests.map((d, i) => ({ seq: i + 1, entry_sha256: d, prev_sha256: i ? digests[i - 1] : ZERO_SHA256 })) });
    const good = entry({ statement: `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`, subject_sha256: m.sha256 });
    // no restore: both are breaks, the lower first entry named (the older one's a bound: it has no copy)
    expect(await input(store, [], [old, later])).toMatchObject({ backup_break: { seq: 1, backup: o.name, bound: true }, source: "backup", backup: l.name });
    // the restore explains the later one (made after the backup it cites, its head at or above the restore entry), not the older one
    const r = await input(store, [good], [old, later]);
    expect(r).toMatchObject({ anchor: at, source: "restore", backup: m.name, restore_break: null, backup_break: { seq: 1, backup: o.name },
      warnings: [{ source: "restore", reason: "restore_below_backup", restores: [{ restore_seq: 3, backup: m.name, differences: [{ backup: l.name, head: later, first_bad_seq: 3 }] }] }] });
    // held by the record: neither a break nor a warning; the anchor is the newest backup's head, above the restore's
    expect(await input(store, [good])).toEqual({ anchor: later, source: "backup", backup: l.name, restore_break: null });
  });
  it("which backups a restore explains (review round 3, H1; round 4, M1; round 5, M1): its head at or above the restore entry, made after the cited backup by export id, not holding the restore entry, and its own copy a verified chain ending at its head; a manifest without the restores list never; another installation's backup is cited below every own id", () => {
    const R = { seq: 3, entry_sha256: "d".repeat(64) };
    const c = { restore_seq: 3, entry_sha256: R.entry_sha256, backup: `${IDENTITY}/20260101T000000000Z` };
    const h = (seq: number) => ({ seq, entry_sha256: "a".repeat(64) });
    /** A backup as prepareBackups gives it: its copy a map 1..head (`at` sets digests), `chain` whether it was verified as one. */
    const b = (id: string, head: GodHead | null, restores: GodHead[] | null = [], chain = true, at: Record<number, string> = {}) =>
      ({ id, head, restores, chain, held: true as boolean | null, copy: head ? new Map(Array.from({ length: head.seq }, (_, i) => [i + 1, i + 1 === head.seq ? head.entry_sha256 : at[i + 1] ?? sha(`entry ${i + 1}`)] as [number, string])) : null });
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(3)))).toBe(true);
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(2)))).toBe(false);   // below the restore entry
    expect(restoreExplains(c, IDENTITY, b("20260101T000000000Z", h(9)))).toBe(false);   // the cited backup itself
    expect(restoreExplains(c, IDENTITY, b("20251231T000000000Z", h(9)))).toBe(false);   // made before it
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", null))).toBe(false);
    // a backup that holds the restore entry is never explained by it: its manifest's list has that seq and digest
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(5), [R]))).toBe(false);
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(5), [{ seq: 3, entry_sha256: "e".repeat(64) }]))).toBe(true);   // another entry at 3
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(5), null))).toBe(false);   // a headed manifest with no list
    // the copy must read and be a verified chain ending at the head (copyChainBreak, below), and must not hold the restore entry
    expect(restoreExplains(c, IDENTITY, { ...b("20260102T000000000Z", h(5)), copy: null })).toBe(false);   // no copy
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(5), [], false))).toBe(false);   // not a verified chain
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(5), [], true, { 3: R.entry_sha256 }))).toBe(false);   // the copy holds R (only its kind changed)
    // its manifest must record held: true (review round 8, L1): one that records no held, or held: false, is never explained
    expect(restoreExplains(c, IDENTITY, { ...b("20260102T000000000Z", h(5)), held: null })).toBe(false);
    expect(restoreExplains(c, IDENTITY, { ...b("20260102T000000000Z", h(5)), held: false })).toBe(false);
    // another installation's backup: every own id is after it (the lower bound is ""), still not one holding the entry
    const other = { ...c, backup: "fedcba9876543210/29990101T000000000Z" };
    expect(restoreExplains(other, IDENTITY, b("20000101T000000000Z", h(3)))).toBe(true);
    expect(restoreExplains(other, IDENTITY, b("20000101T000000000Z", h(3), [R]))).toBe(false);
    expect(restoreCitation({ seq: 3, entry_sha256: R.entry_sha256, statement: `Restored from the backup ${c.backup} (manifest SHA-256 ${"b".repeat(64)}), whose newest GOD record entry is 2 (${"c".repeat(64)}).` }))
      .toEqual({ restore_seq: 3, entry_sha256: R.entry_sha256, backup: c.backup, identity: IDENTITY, export_id: "20260101T000000000Z", manifest_sha256: "b".repeat(64), head: { seq: 2, entry_sha256: "c".repeat(64) } });
    expect(restoreCitation({ seq: 3, statement: "anything else" })).toBeNull();
  });
  it("a statement that does not parse, or whose fields disagree with the entry's, is unconfirmed", async () => {
    const store = new MemoryStore(); const at = { seq: 2, entry_sha256: "e".repeat(64) }; const m = store.backup("20260101T000000000Z", at);
    const good = `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`;
    expect(await input(store, [entry({ statement: good, subject_sha256: m.sha256 })])).toMatchObject({ anchor: at, source: "restore" });
    for (const bad of [entry({ statement: `${good} `, subject_sha256: m.sha256 }), entry({ statement: good, subject_sha256: "0".repeat(64) }),
      entry({ statement: good, subject_sha256: m.sha256, cites_seq: 1 }), entry({ statement: good, subject_sha256: m.sha256, seq: 4 }),
      entry({ statement: good, subject_sha256: m.sha256, prev_sha256: "1".repeat(64) })])
      expect(await input(store, [bad]), JSON.stringify(bad)).toMatchObject({ source: "backup", restore_break: { seq: bad.seq, reason: "restore_unconfirmed" } });
  });
  it("a manifest's head, and the snapshot's: malformed heads are none; an empty record is 0 with the zero digest", () => {
    expect(manifestHead({ god_record: { head: { seq: 3, entry_sha256: "a".repeat(64) } } })).toEqual({ seq: 3, entry_sha256: "a".repeat(64) });
    for (const m of [null, {}, { god_record: {} }, { god_record: { head: { seq: -1, entry_sha256: "a".repeat(64) } } }, { god_record: { head: { seq: 1, entry_sha256: "A".repeat(64) } } }])
      expect(manifestHead(m)).toBeNull();
    expect(snapshotGodHead({ tables: [{ name: "god_record", columns: [{ name: "seq" }, { name: "entry_sha256" }], rows: [] }] })).toEqual({ seq: 0, entry_sha256: ZERO_SHA256 });
    expect(snapshotGodHead({ tables: [{ name: "god_record", columns: [{ name: "seq" }, { name: "entry_sha256" }], rows: [["2", "b".repeat(64)], ["10", "c".repeat(64)]] }] })).toEqual({ seq: 10, entry_sha256: "c".repeat(64) });
    expect(snapshotGodHead({ tables: [] })).toBeNull();
    // the restore entries a manifest records it holds, and the snapshot's (review round 3, H1)
    const R = { seq: 3, entry_sha256: "d".repeat(64) };
    expect(manifestRestores({ god_record: { head: R, restores: [R] } })).toEqual([R]);
    expect(manifestRestores({ god_record: { head: R, restores: [] } })).toEqual([]);
    for (const m of [{ god_record: { head: R } }, { god_record: { head: R, restores: "x" } }, { god_record: { head: R, restores: [{ seq: 0, entry_sha256: R.entry_sha256 }] } },
      { god_record: { head: R, restores: [{ seq: 3, entry_sha256: "D".repeat(64) }] } }])
      expect(manifestRestores(m), JSON.stringify(m)).toBeNull();
    const cols = [{ name: "seq" }, { name: "entry_kind" }, { name: "entry_sha256" }];
    expect(snapshotGodRestores({ tables: [{ name: "god_record", columns: cols, rows: [["4", "restore", "c".repeat(64)], ["1", "grant", "a".repeat(64)], ["3", "restore", R.entry_sha256]] }] }))
      .toEqual([R, { seq: 4, entry_sha256: "c".repeat(64) }]);
    expect(snapshotGodRestores({ tables: [] })).toBeNull();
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
    for (const rb of [{ seq: 0, reason: "restore_unconfirmed" }, { seq: "x", reason: "restore_unconfirmed" }, { seq: 3, reason: "chain" }, { seq: 3 }, "3", 3, [], true])
      await expect(call({ source: "none", restore_break: rb }), JSON.stringify(rb)).rejects.toThrow(/ERR_UNPROCESSABLE: a restore break names the restore entry's seq and the reason restore_unconfirmed/);
    for (const backup of ["no-slash", "ABC/20260101T000000000Z", "abc/2026-01-01"])
      await expect(call({ source: "backup", anchor: a, backup }), backup).rejects.toThrow(/ERR_UNPROCESSABLE: a backup is named <identity>\/<export id>/);
    await expect(call({ source: "backup", anchor: { seq: -1, entry_sha256: "a".repeat(64) } })).rejects.toThrow(/ERR_UNPROCESSABLE: an anchor is a seq of 0 or more/);
    // the anchor's digest malformed (review round 2, L-b): too short, upper case, not hex, missing, not a string; a seq that is no whole number
    for (const anchor of [{ seq: 1, entry_sha256: "a".repeat(63) }, { seq: 1, entry_sha256: "A".repeat(64) }, { seq: 1, entry_sha256: "g".repeat(64) },
      { seq: 1 }, { seq: 1, entry_sha256: 5 }, { seq: 1.5, entry_sha256: "a".repeat(64) }, { seq: "1", entry_sha256: "a".repeat(64) }])
      await expect(call({ source: "backup", anchor }), JSON.stringify(anchor)).rejects.toThrow(/ERR_UNPROCESSABLE: an anchor is a seq of 0 or more/);
    for (const bb of [{ seq: 0, backup: `${IDENTITY}/20260101T000000000Z` }, { seq: 3 }, { seq: 3, backup: "bad" }, "x", 3])
      await expect(call({ source: "none", backup_break: bb }), JSON.stringify(bb)).rejects.toThrow(/ERR_UNPROCESSABLE: a backup break names the first entry that differs/);
    for (const warnings of ["x", {}, [1], [{}], [{ reason: "something_else" }], [{ reason: 3 }]])
      await expect(call({ source: "none", warnings }), JSON.stringify(warnings)).rejects.toThrow(/ERR_UNPROCESSABLE: the warnings are a list of objects, each with a known reason/);
    await expect(call([])).rejects.toThrow(/ERR_UNPROCESSABLE: the check takes an object/);
    // a well-formed input is read; warnings are echoed, a backup break named
    expect((await call({ source: "none" })).rows[0].r).not.toHaveProperty("warnings");
    expect((await call({ source: "none", warnings: [] })).rows[0].r).not.toHaveProperty("warnings");
    const w = [{ source: "backup", reason: "backup_unusable", backups: [{ name: `${IDENTITY}/20260101T000000000Z`, reason: "no_head" }] }];
    expect((await call({ source: "none", restore_break: null, warnings: w })).rows[0]).toMatchObject({ r: { ok: true, anchor_source: "none", warnings: w } });
    expect((await call({ source: "none", backup_break: { seq: 2, backup: `${IDENTITY}/20260101T000000000Z` } })).rows[0])
      .toMatchObject({ r: { ok: false, first_bad_seq: 2, reason: "backup_not_contained", break_backup: `${IDENTITY}/20260101T000000000Z` } });
  });
  it("god_record_uncontained: one query over the pairs, the heads the record does not hold, each with the first entry known to differ; a backup of an empty record is held", async () => {
    const u = async (heads: unknown) => (await q<{ r: unknown }>(`select god_record_uncontained($1::jsonb) as r`, [JSON.stringify(heads)])).rows[0].r;
    const head = await headNow(); const two = await entryAt(2);
    expect(await u([])).toEqual([]);
    expect(await u([head, two, { seq: 0, entry_sha256: ZERO_SHA256 }])).toEqual([]);
    expect(await u([{ seq: 2, entry_sha256: "a".repeat(64) }, { seq: head.seq + 5, entry_sha256: "b".repeat(64) }, { seq: 0, entry_sha256: "c".repeat(64) }])).toEqual([
      { seq: 0, entry_sha256: "c".repeat(64), first_bad_seq: 1 }, { seq: 2, entry_sha256: "a".repeat(64), first_bad_seq: 2 },
      { seq: head.seq + 5, entry_sha256: "b".repeat(64), first_bad_seq: head.seq + 1 }]);
    for (const bad of [null, {}, "x", [1], [{ seq: -1, entry_sha256: "a".repeat(64) }], [{ seq: 1 }], [{ seq: 1, entry_sha256: "A".repeat(64) }], [{ seq: "1", entry_sha256: "a".repeat(64) }]])
      await expect(u(bad), JSON.stringify(bad)).rejects.toThrow(/ERR_UNPROCESSABLE: the heads are a list/);
    for (const role of ["anon", "authenticated"])
      expect((await q<{ ok: boolean }>(`select has_function_privilege($1, 'public.god_record_uncontained(jsonb)', 'EXECUTE') as ok`, [role])).rows[0].ok, role).toBe(false);
  });
});

describe("every backup held against the record, the retention and the exports' warnings (review round 2)", () => {
  const OTHER = "fedcba9876543210";
  /** The job's answer and the alert's severity. */
  const run = async (store: AnchorStore) => { const n = notifier(); const r = await runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY }); return { r, severity: n.sent[0]?.severity }; };
  /** Runs `fn` in a transaction that is rolled back. */
  async function inTx<T>(fn: () => Promise<T>): Promise<T> { await q("begin"); try { return await fn(); } finally { await q("rollback"); } }

  // P1 (H-A): no restore entry at all; the newest entries removed, then the next 30-minute backup records the shortened record
  it("entries removed with no restore entry stay a break after the next backup: the backup that held them is still held against the record, and the break named exactly", async () => {
    const store = new MemoryStore();
    store.backup("20260101T000000000Z", await entryAt(2)); const held = await store.now("20260102T000000000Z");
    const r = await inTx(async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 2; ${ON}`);
      const before = await run(store);
      await store.now("20260103T000000000Z");
      return { before, after: await run(store) };
    });
    expect(r.before).toMatchObject({ r: { ok: false, first_bad_seq: 3 }, severity: "critical" });
    expect(r.after).toMatchObject({ r: { ok: false, first_bad_seq: 3, reason: "backup_not_contained", break_backup: held.name, anchor_source: "backup" }, severity: "critical" });
    expect(godCheckAlert(ran(r.after.r), "2026-01-01T00:00:00.000Z", true).summary).toMatch(new RegExp(`broken at entry 3 \\(the backup ${held.name} records entries the record no longer holds`));
  });
  // P1b (H-A; review round 3, M2): entries rewritten through the writer (a chain recomputed), then a later backup records the rewritten head
  it("entries rewritten with a recomputed chain stay a break after a later backup, named exactly from the backup's own copy of the record; without that copy, a bound", async () => {
    const store = new MemoryStore(); const head = await headNow(); const held = await store.now("20260102T000000000Z");
    const bare = new MemoryStore(); const bareHeld = bare.backup("20260102T000000000Z", head);   // a manifest naming no god_record file
    const r = await inTx(async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 2; ${ON}`);
      for (let i = 3; i <= head.seq; i++) await q(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.stephen]);
      const before = await run(store);
      await store.now("20260103T000000000Z"); bare.backup("20260103T000000000Z", await headNow());
      return { before, after: await run(store), bare: await run(bare) };
    });
    // the backup's copy differs from the record first at entry 3, the first rewritten one
    expect(r.before).toMatchObject({ r: { ok: false, first_bad_seq: 3 }, severity: "critical" });
    expect(r.after).toMatchObject({ r: { ok: false, first_bad_seq: 3, reason: "backup_not_contained", break_backup: held.name }, severity: "critical" });
    expect(r.after.r).not.toHaveProperty("first_bad_seq_bound");
    expect(godCheckAlert(ran(r.after.r), "2026-01-01T00:00:00.000Z", true).summary).toMatch(/broken at entry 3 \(the backup/);
    // without the copy, only its head is known: the record differs at or before that entry
    expect(r.bare).toMatchObject({ r: { ok: false, first_bad_seq: head.seq, first_bad_seq_bound: head.seq, reason: "backup_not_contained", break_backup: bareHeld.name }, severity: "critical" });
    const alert = godCheckAlert(ran(r.bare.r), "2026-01-01T00:00:00.000Z", true);
    expect(alert.summary).toMatch(new RegExp(`broken at or before entry ${head.seq} \\(the backup`));
    expect(alert.details).toMatchObject({ first_bad_seq_bound: head.seq });
    // a copy whose digest does not match the manifest's is not read: a bound
    const tamperedCopy = new MemoryStore(); await tamperedCopy.now("20260102T000000000Z");
    tamperedCopy.files.set(`exports/${IDENTITY}/20260102T000000000Z/tables/god_record.ndjson`, new TextEncoder().encode("[\"1\",\"" + "a".repeat(64) + "\"]\n"));
    const r2 = await inTx(async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 2; ${ON}`);
      for (let i = 3; i <= head.seq; i++) await q(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.stephen]);
      tamperedCopy.backup("20260103T000000000Z", await headNow());
      return run(tamperedCopy);
    });
    expect(r2).toMatchObject({ r: { ok: false, first_bad_seq: head.seq, first_bad_seq_bound: head.seq, reason: "backup_not_contained" } });
  });
  // P2b (H-A; review round 3, H1 and L5): a restore from another installation's backup explains every own backup that does not hold it
  it("a restore citing another installation's backup: every own backup made before it that the record no longer holds is a warning; a time the owner sets on the restore entry breaks the chain there; the restore entries carry no time", async () => {
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    store.backup("20260101T000000000Z", at); const newest = store.backup("20260102T000000000Z", head, IDENTITY, { copy: true, held: true });
    const other = store.backup("20260105T000000000Z", at, OTHER);
    const r = await inTx(async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 2; ${ON}`);
      await q(`select record_god_restore($1, $2, 2, $3)`, [other.name, other.sha256, at.entry_sha256]);
      const now = await run(store);
      const times = [];
      for (const t of ["2025-01-01", "2026-01-06"]) {
        await state.db!.exec(`${OFF} update god_record set occurred_at = '${t}' where entry_kind = 'restore'; ${ON}`);
        times.push(await run(store));
      }
      return [now, ...times];
    });
    const warnings = [{ reason: "restore_below_backup", restores: [{ restore_seq: 3, backup: other.name, differences: [{ backup: newest.name, first_bad_seq: 3 }] }] }];
    expect(r[0]).toMatchObject({ r: { ok: true, anchor: at, anchor_source: "restore", backup: other.name, warnings }, severity: "warning" });
    // a time the owner sets changes the restore entry's own digest, so the chain breaks there; the anchor and the warnings do not move
    for (const x of r.slice(1)) expect(x).toMatchObject({ r: { ok: false, first_bad_seq: 3, reason: "chain", anchor: at, anchor_source: "restore", warnings }, severity: "critical" });
    // and the check's argument reads no time at all: god_restore_entries gives none (review round 3, L5)
    const restores = (await inTx(async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 2; ${ON}`);
      await q(`select record_god_restore($1, $2, 2, $3)`, [other.name, other.sha256, at.entry_sha256]);
      return (await q<{ r: RestoreEntry[] }>(`select god_restore_entries() as r`)).rows[0].r;
    }));
    expect(restores).toHaveLength(1);
    expect(Object.keys(restores[0]).sort()).toEqual(["cites_seq", "entry_sha256", "prev_sha256", "seq", "statement", "subject_sha256"]);
  });
  // P5: two restores, the second citing a backup made after the first; the backup the first went below still warns
  it("two restores: the backup the first restore went below is explained by it and still warns; the second restore's backups are held", async () => {
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    const older = store.backup("20260101T000000000Z", at); const below = store.backup("20260102T000000000Z", head, IDENTITY, { copy: true, held: true });
    const r = await inTx(async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 2; ${ON}`);
      await q(`select record_god_restore($1, $2, 2, $3)`, [older.name, older.sha256, at.entry_sha256]);
      const b3 = await store.now("20260103T000000000Z"); const h3 = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [b3.name, b3.sha256, h3.seq, h3.entry_sha256]);
      return { ...(await run(store)), b3, h3 };
    });
    expect(r).toMatchObject({ r: { ok: true, anchor: r.h3, anchor_source: "restore", backup: r.b3.name,
      warnings: [{ reason: "restore_below_backup", restores: [{ restore_seq: 3, backup: older.name, differences: [{ backup: below.name, first_bad_seq: 3 }] }] }] }, severity: "warning" });
  });
  // P3 (H-C): the retention never deletes a manifest a restore entry cites, nor a backup a restore explains that the record does not hold
  it("the retention keeps a cited half-hourly backup that is not its day's newest, and the check stays clean after the prune run", async () => {
    const store = new MemoryExportStore(); const head = await headNow();
    const put = (id: string, h: GodHead) => { const bytes = new TextEncoder().encode(JSON.stringify({ format: "cyberos/export/v1", export_id: id, god_record: { head: h, restores: [] } }));
      store.files.set(`exports/${IDENTITY}/${id}/manifest.json`, { bytes, contentType: "application/json" }); return { name: `${IDENTITY}/${id}`, sha256: sha(bytes) }; };
    const cited = put("20260102T000000000Z", head); put("20260102T003000000Z", head);   // the day's newest is the later one
    const plain = planRetention([{ id: "20260102T000000000Z", complete: true }, { id: "20260102T003000000Z", complete: true }, { id: "20260103T000000000Z", complete: true }],
      Date.UTC(2026, 0, 3), { halfHourly: 1, daily: 1 });
    expect(plain.remove).toContain("20260102T000000000Z");   // without the pin it would go
    const r = await inTx(async () => {
      await q(`select record_god_restore($1, $2, $3, $4)`, [cited.name, cited.sha256, head.seq, head.entry_sha256]);
      const report = await runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 3)), retain: { halfHourly: 1, daily: 1 } });
      return { report, after: await run(store) };
    });
    expect(r.report.retention).toMatchObject({ deleted: ["20260102T003000000Z"] });
    expect(r.report.retention.error).toBeUndefined();
    expect(store.files.has(`exports/${cited.name}/manifest.json`)).toBe(true);
    expect(r.after).toMatchObject({ r: { ok: true, anchor_source: "backup", first_bad_seq: null }, severity: "info" });
    expect(r.after.r).not.toHaveProperty("warnings");
  });
  it("the retention keeps the backups a restore explains that the record does not hold, so the warning outlives a prune run", async () => {
    const store = new MemoryExportStore(); const head = await headNow(); const at = await entryAt(2);
    /** A manifest recording `h`; with `copy`, the record's own entries 1..h as its god_record file (a chain: review round 4, M1) and
     *  `held: true` (a restore explains only such a backup: review round 8, L1). */
    const put = (id: string, h: GodHead, copy = false) => {
      const tables: unknown[] = [];
      if (copy) {
        const file = new TextEncoder().encode(HONEST_ROWS.rows.slice(0, h.seq).map((r) => `${JSON.stringify(r)}\n`).join(""));
        store.files.set(`exports/${IDENTITY}/${id}/tables/god_record.ndjson`, { bytes: file, contentType: "application/x-ndjson" });
        tables.push({ name: "god_record", file: "tables/god_record.ndjson", columns: HONEST_ROWS.columns.map((name) => ({ name })), sha256: sha(file) });
      }
      const bytes = new TextEncoder().encode(JSON.stringify({ format: "cyberos/export/v1", export_id: id, tables, god_record: { head: h, restores: [], ...(copy ? { held: true } : {}) } }));
      store.files.set(`exports/${IDENTITY}/${id}/manifest.json`, { bytes, contentType: "application/json" }); return { name: `${IDENTITY}/${id}`, sha256: sha(bytes) }; };
    const older = put("20260101T000000000Z", at); const held = put("20260101T120000000Z", at); const below = put("20260102T000000000Z", head, true);
    const r = await inTx(async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 2; ${ON}`);
      await q(`select record_god_restore($1, $2, 2, $3)`, [older.name, older.sha256, at.entry_sha256]);
      const report = await runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 3)), retain: { halfHourly: 1, daily: 1 } });
      return { report, after: await run(store) };
    });
    expect(r.report.retention.deleted).toEqual([held.name.split("/")[1]]);   // a backup the record holds goes by the usual rule
    // the run's snapshot does not hold the previous backup's head (the in-place restore went below it), and the restore it holds explains
    // that backup, judged from its verified copy, as the nightly check judges it: a warning naming the restore, that backup kept (round 5, L-1)
    expect(r.report.god_record_regressed).toEqual({ backup: below.name, head, restore: { restore_seq: 3, backup: older.name } });
    expect(exportReportAlert(r.report)).toMatchObject({ severity: "warning", summary: expect.stringContaining(`which the restore entry 3 (from the backup ${older.name}) explains`) });
    expect(store.files.has(`exports/${older.name}/manifest.json`)).toBe(true);
    expect(store.files.has(`exports/${below.name}/manifest.json`)).toBe(true);
    expect(r.after).toMatchObject({ r: { ok: true, warnings: [{ reason: "restore_below_backup", restores: [{ restore_seq: 3, differences: [{ backup: below.name }] }] }] }, severity: "warning" });
  });
  // P4 (M-A): the exports' manifests carry the warnings the job raises, never a clean statement
  it("the GOD record export's and the complete archive's manifests carry the job's warnings: restore_below_backup and newest_backup_unusable", async () => {
    const url = "https://abcdefghijklmnopqrst.supabase.co"; const id = headIdentity(url); const urlBefore = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const head = await headNow(); const at = await entryAt(2);
    const manifests = async () => {
      as(U.stephen); resetNewestBackupCache();
      const god = (await res(godExportRoute(get()))).body.manifest.god_record;
      resetNewestBackupCache();
      const archive = await res(exportsRoute(post("/api/v1/exports", { kind: "project-archive", scope: { projectId: state.project }, requestId: randomUUID() })));
      expect(archive.status).toBe(201);
      return [god, archive.body.manifest.god_record];
    };
    process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const below = new MemoryStore(); const older = below.backup("20260101T000000000Z", at, id); below.backup("20260102T000000000Z", head, id, { copy: true, held: true });
      blob.store = below;
      const r = await inTx(async () => {
        await state.db!.exec(`${OFF} delete from god_record where seq > 2; ${ON}`);
        await q(`select record_god_restore($1, $2, 2, $3)`, [older.name, older.sha256, at.entry_sha256]);
        const job = await runGodCheck(transitionClient() as never, notifier(), { store: below, identity: id });
        return { job, m: await manifests() };
      });
      for (const m of r.m) expect(m).toEqual(expect.objectContaining({ ok: true, warnings: (r.job as CheckResult).warnings }));
      expect((r.job as CheckResult).warnings).toEqual([expect.objectContaining({ reason: "restore_below_backup" })]);
      const unusable = new MemoryStore(); unusable.backup("20260101T000000000Z", head, id);
      unusable.files.set(`exports/${id}/20260102T000000000Z/manifest.json`, new TextEncoder().encode("{not json"));
      blob.store = unusable;
      const r2 = await inTx(async () => manifests());
      for (const m of r2) expect(m).toMatchObject({ ok: true, warnings: [{ reason: "newest_backup_unusable", passed_over: [{ name: `${id}/20260102T000000000Z`, reason: "unreadable" }] }] });
      // with no warning the manifests carry none
      const clean = new MemoryStore(); clean.backup("20260101T000000000Z", head, id); blob.store = clean;
      for (const m of await inTx(async () => manifests())) expect(m).not.toHaveProperty("warnings");
    } finally {
      blob.store = null; as(U.stephen); resetNewestBackupCache();
      if (urlBefore === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = urlBefore;
    }
  });
});

describe("a restore explains only the backups that do not hold it; the retention keeps every backup the record does not hold (review round 3)", () => {
  const OTHER = "fedcba9876543210";
  const run = async (store: AnchorStore, o: { now?: Date; retain?: { halfHourly?: number; daily?: number } } = {}) => {
    const n = notifier();
    const r = await runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY, ...(o.now ? { now: () => o.now! } : {}), ...(o.retain ? { retain: o.retain } : {}) });
    return { r, severity: n.sent[0]?.severity, summary: n.sent[0]?.summary, details: n.sent[0]?.details };
  };
  async function inTx<T>(fn: () => Promise<T>): Promise<T> { await q("begin"); try { return await fn(); } finally { await q("rollback"); } }
  const append = async (n: number) => { for (let i = 0; i < n; i++) await q(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.stephen]); };
  const cut = (above: number) => state.db!.exec(`${OFF} delete from god_record where seq > ${above}; ${ON}`);

  // Q1: an in-place restore, entries added and backed up, then those later entries removed
  it("Q1: after an in-place restore, a later backup that holds the restore entry is a break when its entries are removed, never a warning", async () => {
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    const older = store.backup("20260101T000000000Z", at); const below = store.backup("20260102T000000000Z", head, IDENTITY, { copy: true, held: true });
    const r = await inTx(async () => {
      await cut(2);
      await q(`select record_god_restore($1, $2, 2, $3)`, [older.name, older.sha256, at.entry_sha256]);   // the restore entry 3
      await append(4);                                                                                      // entries 4 to 7
      const witness = await store.now("20260110T000000000Z");                                              // holds the restore entry and 4 to 7
      const clean = await run(store);
      await cut(4);                                                                                         // the tamper, weeks later
      await store.now("20260201T000000000Z");
      return { witness, clean, tampered: await run(store) };
    });
    expect(r.clean).toMatchObject({ r: { ok: true, warnings: [{ reason: "restore_below_backup", restores: [{ restore_seq: 3, differences: [{ backup: below.name }] }] }] }, severity: "warning" });
    expect(r.tampered).toMatchObject({ r: { ok: false, first_bad_seq: 5, reason: "backup_not_contained", break_backup: r.witness.name }, severity: "critical" });
  });
  // Q2: a restore entry citing the newest backup, then a later tamper
  it("Q2: a restore entry citing the newest backup raises nothing, and a later tamper is still a break", async () => {
    const store = new MemoryStore(); const head = await headNow(); const newest = store.backup("20260102T000000000Z", head);
    const r = await inTx(async () => {
      await q(`select record_god_restore($1, $2, $3, $4)`, [newest.name, newest.sha256, head.seq, head.entry_sha256]);
      const atInsert = await run(store);
      await append(4);
      const later = await store.now("20260110T000000000Z");
      const before = await run(store);
      await cut(head.seq + 2);
      await store.now("20260111T000000000Z");
      return { atInsert, before, later, tampered: await run(store) };
    });
    expect(r.atInsert).toMatchObject({ r: { ok: true }, severity: "info" });
    expect(r.before).toMatchObject({ r: { ok: true }, severity: "info" });
    expect(r.tampered).toMatchObject({ r: { ok: false, first_bad_seq: head.seq + 3, reason: "backup_not_contained", break_backup: r.later.name }, severity: "critical" });
  });
  // Q3: a restore onto a fresh installation from another one's backup, then a later tamper
  it("Q3: after a restore from another installation's backup, a later own backup that holds the restore entry is a break when its entries are removed", async () => {
    const store = new MemoryStore(); const head = await headNow(); const other = store.backup("20260101T000000000Z", head, OTHER);
    const r = await inTx(async () => {
      await q(`select record_god_restore($1, $2, $3, $4)`, [other.name, other.sha256, head.seq, head.entry_sha256]);
      await append(3);
      const own = await store.now("20260105T000000000Z");
      const clean = await run(store);
      await cut(head.seq + 2);
      await store.now("20260106T000000000Z");
      return { own, clean, tampered: await run(store) };
    });
    expect(r.clean).toMatchObject({ r: { ok: true }, severity: "info" });
    expect(r.tampered).toMatchObject({ r: { ok: false, first_bad_seq: head.seq + 3, reason: "backup_not_contained", break_backup: r.own.name }, severity: "critical" });
  });
  // Q6: a restore citing a backup of this installation made after the tamper
  it("Q6: a restore entry citing an own backup made after the tamper does not explain the backup that holds the removed entries", async () => {
    const store = new MemoryStore(); const head = await headNow(); const evidence = store.backup("20260102T000000000Z", head, IDENTITY, { copy: true, held: true });
    const r = await inTx(async () => {
      await cut(3);
      const after = await store.now("20260103T000000000Z"); const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [after.name, after.sha256, h.seq, h.entry_sha256]);
      return run(store);
    });
    // the evidence's copy is a verified chain that does not hold the restore entry, so only the citation order keeps the restore from
    // explaining it (review round 5, L-6): the evidence is a break, named exactly at entry 4 from its copy; the later backup's copy
    // lacks the evidence's head too (backup_regressed at the same entry, reported after it)
    expect(r).toMatchObject({ r: { ok: false, first_bad_seq: 4, reason: "backup_not_contained", break_backup: evidence.name }, severity: "critical" });
    expect(r.r).not.toHaveProperty("first_bad_seq_bound");
  });
  it("a backup whose manifest records a head and no restores list is never explained: a break", async () => {
    const store = new MemoryStore(); const head = await headNow(); const at = await entryAt(2);
    const older = store.backup("20260101T000000000Z", at); const listless = store.backup("20260102T000000000Z", head, IDENTITY, { restores: null });
    const r = await inTx(async () => {
      await cut(2);
      await q(`select record_god_restore($1, $2, 2, $3)`, [older.name, older.sha256, at.entry_sha256]);
      return run(store);
    });
    // its own copy is not in the store either, so the break is the bound the record gives: the entry after the record's newest
    expect(r).toMatchObject({ r: { ok: false, first_bad_seq: 4, first_bad_seq_bound: 4, reason: "backup_not_contained", break_backup: listless.name }, severity: "critical" });
  });
  // M3: manifests from before migration 0150
  it("manifests with no god_record older than the oldest with a head were made before migration 0150: skipped without a warning and counted; a headless one after a headed one still warns", async () => {
    const store = new MemoryStore(); const head = await headNow();
    store.backup("20251201T000000000Z", null); store.backup("20251202T000000000Z", null);   // no god_record at all
    const good = store.backup("20260101T000000000Z", head);
    const r = await run(store);
    expect(r).toMatchObject({ r: { ok: true, backup: good.name, pre_0150_backups: 2 }, severity: "info", details: { pre_0150_backups: 2 } });
    expect(r.r).not.toHaveProperty("warnings");
    const diag = await checkGodRecord(installerDb, { store, identity: IDENTITY });
    expect(diag).toMatchObject({ ok: true, pre_0150_backups: 2 });
    expect(diag).not.toHaveProperty("warnings");
    // a manifest that records god_record with no head is not from before 0150; one made after a headed backup is unusable
    store.backup("20251203T000000000Z", null, IDENTITY, { godRecord: true });
    const headless = store.backup("20260101T120000000Z", null);
    store.backup("20260102T000000000Z", head);
    const r2 = await run(store);
    expect(r2).toMatchObject({ r: { ok: true, pre_0150_backups: 2, warnings: [{ reason: "backup_unusable",
      backups: [{ name: headless.name, reason: "no_head" }, { name: `${IDENTITY}/20251203T000000000Z`, reason: "no_head" }] }] }, severity: "warning" });
    // an unreadable manifest is never taken for one from before 0150
    const unreadable = new MemoryStore();
    unreadable.files.set(`exports/${IDENTITY}/20251201T000000000Z/manifest.json`, new TextEncoder().encode("{not json"));
    unreadable.backup("20260101T000000000Z", head);
    expect((await run(unreadable)).r).toMatchObject({ ok: true, warnings: [{ reason: "backup_unusable", backups: [{ reason: "unreadable" }] }] });
  });
  // Q4 (H2): no restore at all; the retention keeps the backup that holds the removed entries
  it("Q4: with no restore, a retention run keeps the backup the record does not hold, so the break outlives the prune", async () => {
    const store = new MemoryExportStore(); const head = await headNow();
    const put = (id: string, h: GodHead) => { const bytes = new TextEncoder().encode(JSON.stringify({ format: "cyberos/export/v1", export_id: id, god_record: { head: h, restores: [] } }));
      store.files.set(`exports/${IDENTITY}/${id}/manifest.json`, { bytes, contentType: "application/json" }); };
    put("20260101T000000000Z", await entryAt(2)); put("20260102T000000000Z", head);
    const r = await inTx(async () => {
      await cut(2);
      const before = await run(store);
      const report = await runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 3)), retain: { halfHourly: 1, daily: 1 } });
      return { before, report, after: await run(store) };
    });
    expect(r.before).toMatchObject({ r: { ok: false, first_bad_seq: 3 }, severity: "critical" });
    expect(r.report.retention).toMatchObject({ deleted: ["20260101T000000000Z"] });   // the record holds its head: it goes by the usual rule
    expect(r.report.god_record_regressed).toEqual({ backup: `${IDENTITY}/20260102T000000000Z`, head });   // round 4, H1
    expect(r.report.retention.error).toBeUndefined();
    expect(store.files.has(`exports/${IDENTITY}/20260102T000000000Z/manifest.json`)).toBe(true);
    expect(r.after).toMatchObject({ r: { ok: false, first_bad_seq: 3, reason: "backup_not_contained", break_backup: `${IDENTITY}/20260102T000000000Z` }, severity: "critical" });
  });
  it("a retention run keeps, for this run, an export whose manifest cannot be read or whose read fails, and reports it; one that records no head goes", async () => {
    const store = new MemoryExportStore(); const head = await headNow();
    const put = (id: string, body: string) => store.files.set(`exports/${IDENTITY}/${id}/manifest.json`, { bytes: new TextEncoder().encode(body), contentType: "application/json" });
    put("20260101T000000000Z", "{not json");
    put("20260101T010000000Z", JSON.stringify({ export_id: "20260101T010000000Z", god_record: { head, restores: [] } }));
    put("20260101T020000000Z", JSON.stringify({ export_id: "20260101T020000000Z" }));   // before migration 0150
    const read = store.read.bind(store);
    store.read = async (p: string) => { if (p.endsWith("20260101T010000000Z/manifest.json")) throw new Error("store unavailable"); return read(p); };
    const report = await inTx(() => runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 3)), retain: { halfHourly: 1, daily: 1 } }));
    expect(report.retention.deleted).toEqual(["20260101T020000000Z"]);
    expect(report.retention.error).toBe("kept 2 exports whose manifest could not be read, for this run: 20260101T000000000Z, 20260101T010000000Z");
    expect(store.files.has(`exports/${IDENTITY}/20260101T000000000Z/manifest.json`)).toBe(true);
    expect(store.files.has(`exports/${IDENTITY}/20260101T010000000Z/manifest.json`)).toBe(true);
  });
  it("the export's manifest records the restore entries it holds, from the same snapshot as its head", async () => {
    const store = new MemoryExportStore(); const head = await headNow();
    const r = await inTx(async () => {
      const first = await runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 1)) });
      const m = JSON.parse(new TextDecoder().decode((await store.read(`exports/${IDENTITY}/${first.export_id}/manifest.json`))!));
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${IDENTITY}/${first.export_id}`, sha((await store.read(`exports/${IDENTITY}/${first.export_id}/manifest.json`))!), head.seq, head.entry_sha256]);
      const R = await headNow();
      const second = await runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 2)) });
      const m2 = JSON.parse(new TextDecoder().decode((await store.read(`exports/${IDENTITY}/${second.export_id}/manifest.json`))!));
      return { m, m2, R };
    });
    expect(r.m.god_record).toEqual({ head, restores: [], held: true });
    expect(r.m2.god_record).toEqual({ head: r.R, restores: [r.R], held: true });
  });
  // Q5 and M1: restore entries pin backups on the database's word; more than four kept only so raise retention_pinned
  it("Q5: backups kept only because a restore entry cites them: four raise nothing, a fifth makes the nightly check raise retention_pinned", async () => {
    const store = new MemoryExportStore(); const retain = { halfHourly: 1, daily: 1 };
    const exportOn = (d: number) => runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, d)), retain });
    const cite = async (exportId: string) => {
      const h = await headNow(); const bytes = (await store.read(`exports/${IDENTITY}/${exportId}/manifest.json`))!;
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${IDENTITY}/${exportId}`, sha(bytes), h.seq, h.entry_sha256]);
    };
    const r = await inTx(async () => {
      for (let d = 1; d <= 4; d++) await cite((await exportOn(d)).export_id);
      const six = (await exportOn(6)).export_id;
      const four = await run(store, { now: new Date(Date.UTC(2026, 0, 6)), retain });
      await cite((await exportOn(7)).export_id);
      const last = await exportOn(9);
      const kept = [...new Set([...store.files.keys()].filter((p) => p.endsWith("/manifest.json")).map((p) => p.split("/")[2]))].sort();
      return { four, six, kept, last, five: await run(store, { now: new Date(Date.UTC(2026, 0, 9)), retain }) };
    });
    expect(r.four).toMatchObject({ r: { ok: true }, severity: "info" });
    expect(r.four.r).not.toHaveProperty("warnings");
    // the retention kept the five cited, the newest, and removed the day-6 export no restore cites
    expect(r.kept).toHaveLength(6);
    expect(r.kept).not.toContain(r.six);
    expect(r.five).toMatchObject({ r: { ok: true, warnings: [{ source: "backup", reason: "retention_pinned", count: 5 }] }, severity: "warning" });
    const w = (r.five.r as CheckResult).warnings![0] as { restores: Array<{ restore_seq: number; backup: string }> };
    expect(w.restores).toHaveLength(5);
    expect(r.five.summary).toMatch(/retention_pinned: 5 backups are kept only because a restore entry cites them \(more than 4\)/);
  }, 120_000);
  it("the manifests are read at most eight at a time, in the listing's order (L4; review round 4, L5: the reads listBackups makes)", async () => {
    const store = new MemoryStore(); const head = await headNow();
    const ids = Array.from({ length: 30 }, (_, i) => `202601${String(i + 1).padStart(2, "0")}T000000000Z`);
    for (const id of ids) store.backup(id, head, IDENTITY, { copy: true, held: true });   // each backup: its manifest and its copy of the record
    let inFlight = 0; let most = 0; let reads = 0;
    const read = store.read.bind(store);
    store.read = async (path: string) => {
      inFlight++; reads++; most = Math.max(most, inFlight);
      try { await new Promise((r) => setTimeout(r, 1)); return await read(path); } finally { inFlight--; }
    };
    const backups = await listBackups(store, IDENTITY);
    expect(READ_CONCURRENCY).toBe(8);
    expect(reads).toBe(60);
    expect(most).toBe(8);
    expect(backups.map((x) => x.id)).toEqual(ids);
    expect(backups.every((x) => x.copy?.length === head.seq)).toBe(true);
  });
});

describe("backups never go back; a restore explains only a backup whose own copy is a chain (review round 4)", () => {
  const ID = IDENTITY;
  const day = (d: number) => () => new Date(Date.UTC(2026, 0, d));
  const small = { halfHourly: 1, daily: 1 };
  const run = async (store: AnchorStore, retain?: { halfHourly?: number; daily?: number }) => {
    const n = notifier();
    const r = await runGodCheck(transitionClient() as never, n, { store, identity: ID, ...(retain ? { retain } : {}) });
    return { r, severity: n.sent[0]?.severity, summary: n.sent[0]?.summary };
  };
  async function inTx<T>(fn: () => Promise<T>): Promise<T> { await q("begin"); try { return await fn(); } finally { await q("rollback"); } }
  const append = async (n: number) => { for (let i = 0; i < n; i++) await q(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.stephen]); };
  /** A client whose export_snapshot sees `hide` (in a savepoint rolled back right after the snapshot): what an owner with direct
   *  access does around the 30-minute export, since the snapshot is one call that sees one MVCC snapshot (the reviewer's P1, P2). */
  const shaping = (hide: string) => {
    const base = transitionClient() as unknown as { rpc: (fn: string, args?: Record<string, unknown>) => Promise<unknown> };
    return { ...base, rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      if (fn !== "export_snapshot") return base.rpc(fn, args);
      await q("savepoint shape"); await state.db!.exec(`${OFF} ${hide} ${ON}`);
      try { return await base.rpc(fn, args); } finally { await q("rollback to savepoint shape"); }
    } } as never;
  };
  const kept = (store: MemoryExportStore) => [...new Set([...store.files.keys()].filter((p) => p.endsWith("/manifest.json")).map((p) => p.split("/")[2]))].sort();

  // the reviewer's P1: the owner keeps entries out of the next snapshot, the retention would prune the backup that held them, then
  // the entries are removed
  it("P1: a snapshot that drops entries an earlier backup holds is critical at the export, that backup is kept, the check names the first entry the copies differ at, and the removal stays a break", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await runExport(transitionClient() as never, store, { identity: ID, now: day(1), retain: small });
      const h0 = await headNow();
      const r2 = await runExport(shaping(`delete from god_record where seq > 3;`), store, { identity: ID, now: day(2), retain: small });
      const between = await run(store, small);
      const keptAfter = kept(store);
      await state.db!.exec(`${OFF} delete from god_record where seq > 3; ${ON}`);   // the removal
      return { r1, r2, h0, between, keptAfter, after: await run(store, small) };
    });
    expect(out.r2.god_record_regressed).toEqual({ backup: `${ID}/${out.r1.export_id}`, head: out.h0 });
    expect(exportReportAlert(out.r2)).toMatchObject({ severity: "critical", summary: expect.stringContaining(`does not hold the previous backup ${ID}/${out.r1.export_id}'s newest entry ${out.h0.seq}`) });
    expect(out.r2.retention.deleted).toEqual([]);
    expect(out.keptAfter).toEqual([out.r1.export_id, out.r2.export_id]);
    expect(out.between).toMatchObject({ r: { ok: false, first_bad_seq: 4, reason: "backup_regressed", break_backup: `${ID}/${out.r2.export_id}`,
      break_earlier_backup: `${ID}/${out.r1.export_id}` }, severity: "critical" });
    expect(out.between.r).not.toHaveProperty("first_bad_seq_bound");
    expect(out.between.summary).toMatch(new RegExp(`broken at entry 4 \\(the backups ${ID}/${out.r1.export_id} and ${ID}/${out.r2.export_id} differ at entry 4, and no confirmed restore explains it`));
    expect(out.after).toMatchObject({ r: { ok: false, first_bad_seq: 4 }, severity: "critical" });
  });
  // the reviewer's P1b: the same with the default retention, before the honest backup ages out
  it("P1b: with the default retention, a later backup whose head is below an earlier one's is a break, never a heartbeat", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      await runExport(transitionClient() as never, store, { identity: ID, now: day(1) });
      await runExport(shaping(`delete from god_record where seq > 3;`), store, { identity: ID, now: day(2) });
      return run(store);
    });
    expect(out).toMatchObject({ r: { ok: false, first_bad_seq: 4, reason: "backup_regressed" }, severity: "critical" });
  });
  it("a later backup whose copy cannot be read and whose head is below an earlier one's is a break, as a bound at the entry after its head", async () => {
    const store = new MemoryStore(); const head = await headNow();
    const earlier = store.backup("20260101T000000000Z", head); const later = store.backup("20260102T000000000Z", await entryAt(3));
    const out = await run(store);
    expect(out).toMatchObject({ r: { ok: false, first_bad_seq: 4, first_bad_seq_bound: 4, reason: "backup_regressed", break_backup: later.name, break_earlier_backup: earlier.name },
      severity: "critical", summary: expect.stringMatching(/broken at or before entry 4/) });
    // the same heads with readable copies that agree: nothing
    const honest = new MemoryStore(); honest.backup("20260101T000000000Z", await entryAt(3), ID, { copy: true, held: true }); honest.backup("20260102T000000000Z", head, ID, { copy: true, held: true });
    expect(await run(honest)).toMatchObject({ r: { ok: true }, severity: "info" });
  });
  // the reviewer's P2 and its shaping variants: a forged restore citing the newest backup, the next snapshot shaped so the restore
  // entry does not show as held, the entries after it left as they are, then a tamper below that backup's head. What these catch: a
  // shaped snapshot that is not a verified chain. One rewritten from the restore entry on with every digest computed again is a
  // verified chain: the closing rule finds it, a snapshot shaped while the record is not ("P2 recomputed", review round 6 and 7). It
  // does not find a record rewritten from just before the snapshot until the export holds the snapshot's head against it (one call
  // later), then put back (C1, D2; review round 8, L2): for that, as for a forged restore over a truncated
  // record (C1b), the lasting signal is restore_below_backup on every run, with the backups kept, and nothing outside the database
  // confirms restores yet (review round 7)
  for (const [what, hide] of [
    ["the restore entry deleted at snapshot time", (r: number) => `delete from god_record where seq = ${r};`],
    ["only the restore entry's kind changed", (r: number) => `update god_record set entry_kind = 'grant' where seq = ${r};`],
    ["the restore entry's digest rewritten", (r: number) => `update god_record set entry_sha256 = repeat('9', 64) where seq = ${r};`],
    // the reviewer's round 5 N2: the next entry's link fixed up, so only the digest computed from the row finds it (review round 5, M1)
    ["the restore entry's digest rewritten and the next entry's link fixed up (N2)",
      (r: number) => `update god_record set entry_sha256 = repeat('9', 64) where seq = ${r}; update god_record set prev_sha256 = repeat('9', 64) where seq = ${r + 1};`],
  ] as const)
    it(`P2: ${what}: the shaped snapshot is not a verified chain, so the restore never explains it and the tamper is a break`, async () => {
      const store = new MemoryExportStore();
      const out = await inTx(async () => {
        const r1 = await runExport(transitionClient() as never, store, { identity: ID, now: day(1) });
        const h = await headNow();
        await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
        const R = h.seq + 1;
        await append(3);
        const shaped = await runExport(shaping(hide(R)), store, { identity: ID, now: day(2) });
        const clean = await run(store);
        await state.db!.exec(`${OFF} delete from god_record where seq > ${R}; ${ON}`);
        await runExport(transitionClient() as never, store, { identity: ID, now: day(3) });
        return { clean, shaped, tampered: await run(store) };
      });
      // the shaped snapshot is not a verified chain: the export is critical, and the nightly check warns of it (review round 5, M-A)
      expect(out.shaped.god_record_not_chain).toEqual({ first_bad_seq: expect.any(Number) });
      expect(exportReportAlert(out.shaped)).toMatchObject({ severity: "critical" });
      expect(out.clean).toMatchObject({ r: { ok: true, warnings: [{ reason: "backup_not_chain", backups: [{ name: `${ID}/${out.shaped.export_id}` }] }] }, severity: "warning" });
      expect(out.tampered).toMatchObject({ r: { ok: false, reason: "backup_not_contained", break_backup: `${ID}/${out.shaped.export_id}` }, severity: "critical" });
    });
  it("god_record_check reads a backup_regressed break: it names both backups and a bound; a malformed one is refused", async () => {
    const call = (p: unknown) => q<{ r: Record<string, unknown> }>(`select god_record_check($1::jsonb) as r`, [JSON.stringify(p)]);
    const later = `${ID}/20260102T000000000Z`; const earlier = `${ID}/20260101T000000000Z`;
    expect((await call({ source: "none", backup_break: { seq: 2, backup: later, earlier_backup: earlier, reason: "backup_regressed", bound: true } })).rows[0].r)
      .toMatchObject({ ok: false, first_bad_seq: 2, first_bad_seq_bound: 2, reason: "backup_regressed", break_backup: later, break_earlier_backup: earlier });
    expect((await call({ source: "none", backup_break: { seq: 2, backup: later, reason: "backup_not_contained" } })).rows[0].r)
      .toMatchObject({ reason: "backup_not_contained", break_backup: later });
    for (const bb of [{ seq: 2, backup: later, reason: "backup_regressed" }, { seq: 2, backup: later, reason: "backup_regressed", earlier_backup: "bad" },
      { seq: 2, backup: later, earlier_backup: earlier }, { seq: 2, backup: later, reason: "chain" }])
      await expect(call({ source: "none", backup_break: bb }), JSON.stringify(bb)).rejects.toThrow(/ERR_UNPROCESSABLE: a backup break is backup_not_contained, or backup_regressed naming the earlier backup/);
  });
  // review round 4, L2
  it("god_record_first_difference: the first entry at which the record differs from a list; null when the record holds it; refuses what it cannot read", async () => {
    const f = async (entries: unknown) => (await q<{ r: string | null }>(`select god_record_first_difference($1::jsonb) as r`, [JSON.stringify(entries)])).rows[0].r;
    const all = HONEST.map((x) => ({ seq: x.seq, entry_sha256: x.entry_sha256 }));
    const head = all[all.length - 1];
    expect(await f(all)).toBeNull();
    expect(await f(all.slice(0, 2))).toBeNull();
    expect(await f([])).toBeNull();
    expect(Number(await f([all[0], all[0], all[1]]))).toBe(1);   // a seq given twice
    expect(Number(await f([all[0], all[2]]))).toBe(2);   // a gap
    expect(Number(await f([all[0], { seq: 2, entry_sha256: "a".repeat(64) }, all[2]]))).toBe(2);   // another digest
    expect(Number(await f([...all, { seq: head.seq + 1, entry_sha256: "b".repeat(64) }]))).toBe(head.seq + 1);   // beyond the record
    for (const bad of [null, {}, "x", [1], [{ seq: 0, entry_sha256: "a".repeat(64) }], [{ seq: 1, entry_sha256: "A".repeat(64) }],
      [{ seq: 1, entry_sha256: "a".repeat(63) }], [{ seq: "1", entry_sha256: "a".repeat(64) }], [{ seq: 1 }]])
      await expect(f(bad), JSON.stringify(bad)).rejects.toThrow(/ERR_UNPROCESSABLE: the entries are a list of a seq of 1 or more/);
    for (const role of ["anon", "authenticated"])
      expect((await q<{ ok: boolean }>(`select has_function_privilege($1, 'public.god_record_first_difference(jsonb)', 'EXECUTE') as ok`, [role])).rows[0].ok, role).toBe(false);
  });
});

describe("review round 5: a restore excuses only what it explains; copies verified as chains in the database", () => {
  const ID = IDENTITY; const OTHER = "fedcba9876543210";
  const day = (d: number) => () => new Date(Date.UTC(2026, 0, d));
  const run = async (store: AnchorStore, retain?: { halfHourly?: number; daily?: number }) => {
    const n = notifier();
    const r = await runGodCheck(transitionClient() as never, n, { store, identity: ID, ...(retain ? { retain } : {}) });
    return { r, severity: n.sent[0]?.severity, summary: n.sent[0]?.summary };
  };
  async function inTx<T>(fn: () => Promise<T>): Promise<T> { await q("begin"); try { return await fn(); } finally { await q("rollback"); } }
  const append = async (n: number) => { for (let i = 0; i < n; i++) await q(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.stephen]); };
  const shaping = (hide: string) => {
    const base = transitionClient() as unknown as { rpc: (fn: string, args?: Record<string, unknown>) => Promise<unknown> };
    return { ...base, rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      if (fn !== "export_snapshot") return base.rpc(fn, args);
      await q("savepoint shape"); await state.db!.exec(`${OFF} ${hide} ${ON}`);
      try { return await base.rpc(fn, args); } finally { await q("rollback to savepoint shape"); }
    } } as never;
  };
  const exp = (c: unknown, store: MemoryExportStore, d: number) => runExport(c as never, store, { identity: ID, now: day(d) });
  const copyBreak = async (rows: unknown) => (await q<{ r: string | null }>(`select god_record_copy_break($1::jsonb) as r`, [JSON.stringify(rows)])).rows[0].r;
  /** The record's rows as god_record_copy_break takes them: each an object of every column's text form (copyRows' `text`). */
  const textRows = (g: GodRows) => copyRows(g.columns, g.rows)!.map((x) => x.text!);

  // H1: the reviewer's N1, N1b and N4
  it("N1: an old in-place restore held by both copies does not excuse a later shaped snapshot: the export and the nightly check are critical", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const e0 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${e0.export_id}`, e0.manifest_sha256, h.seq, h.entry_sha256]);
      await append(4);
      const e1 = await exp(transitionClient(), store, 2);
      const base = await run(store);
      const e2 = await exp(shaping(`delete from god_record where seq > ${h.seq + 3};`), store, 3);
      return { h, e1, e2, base, between: await run(store) };
    });
    expect(out.base).toMatchObject({ r: { ok: true }, severity: "info" });
    expect(out.e2.god_record_regressed).toEqual({ backup: `${ID}/${out.e1.export_id}`, head: expect.any(Object) });
    expect(exportReportAlert(out.e2)).toMatchObject({ severity: "critical" });
    expect(out.between).toMatchObject({ r: { ok: false, reason: "backup_regressed", first_bad_seq: out.h.seq + 4, break_backup: `${ID}/${out.e2.export_id}`,
      break_earlier_backup: `${ID}/${out.e1.export_id}` }, severity: "critical" });
    expect(out.between.summary).toMatch(new RegExp(`the backups ${ID}/${out.e1.export_id} and ${ID}/${out.e2.export_id} differ at entry ${out.h.seq + 4}`));
  });
  it("N1b: a restore from another installation's backup, held by every own backup, does not excuse a later shaped snapshot", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const o = await runExport(transitionClient() as never, store, { identity: OTHER, now: day(1) });
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${OTHER}/${o.export_id}`, o.manifest_sha256, h.seq, h.entry_sha256]);
      await append(4);
      await exp(transitionClient(), store, 2);
      const base = await run(store);
      const e2 = await exp(shaping(`delete from god_record where seq > ${h.seq + 2};`), store, 3);
      return { base, e2, between: await run(store) };
    });
    expect(out.base).toMatchObject({ r: { ok: true }, severity: "info" });
    expect(exportReportAlert(out.e2)).toMatchObject({ severity: "critical" });
    expect(out.between).toMatchObject({ r: { ok: false, reason: "backup_regressed" }, severity: "critical" });
  });
  it("N4: a restore citing a backup between two others excuses the backup it explains, not a later shaped snapshot that drops entries after it", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      await exp(transitionClient(), store, 1); await append(2);
      const b2 = await exp(transitionClient(), store, 2); const h2 = await headNow(); await append(2);
      await exp(transitionClient(), store, 3);
      await state.db!.exec(`${OFF} delete from god_record where seq > ${h2.seq}; ${ON}`);
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${b2.export_id}`, b2.manifest_sha256, h2.seq, h2.entry_sha256]);
      await append(3);
      const e4 = await exp(transitionClient(), store, 4);
      const afterRestore = await run(store);
      const e5 = await exp(shaping(`delete from god_record where seq > ${h2.seq + 2};`), store, 5);
      return { h2, e4, afterRestore, e5, shaped: await run(store) };
    });
    // the restore explains the backup of day 3, judged from its verified copy: the export warns naming it, the nightly check warns
    expect(out.e4.god_record_regressed).toMatchObject({ restore: { restore_seq: out.h2.seq + 1 } });
    expect(exportReportAlert(out.e4)).toMatchObject({ severity: "warning" });
    expect(out.afterRestore).toMatchObject({ r: { ok: true, warnings: [{ reason: "restore_below_backup" }] }, severity: "warning" });
    // the shaped snapshot holds the restore entry, but the backup of day 4 holds it too, so the restore explains nothing there
    expect(out.e5.god_record_regressed).not.toHaveProperty("restore");
    expect(exportReportAlert(out.e5)).toMatchObject({ severity: "critical" });
    expect(out.shaped).toMatchObject({ r: { ok: false, reason: "backup_regressed", first_bad_seq: out.h2.seq + 3, break_backup: `${ID}/${out.e5.export_id}`,
      break_earlier_backup: `${ID}/${out.e4.export_id}` }, severity: "critical" });
  });
  it("backupRegression: a later copy excuses an earlier head only through a confirmed restore it holds, itself a verified chain, that explains the earlier backup", () => {
    const d = (n: number) => sha(`entry ${n}`);
    const R = { seq: 4, entry_sha256: "d".repeat(64) };
    const c = { restore_seq: 4, entry_sha256: R.entry_sha256, backup: `${ID}/20260101T000000000Z` };
    const map = (n: number, at: Record<number, string> = {}) => new Map(Array.from({ length: n }, (_, i) => [i + 1, at[i + 1] ?? d(i + 1)] as [number, string]));
    // the earlier backup: entries 1..5, not holding R; the later: 1..3, R, 5' (the restore went below the earlier one)
    const earlier = { name: `${ID}/20260102T000000000Z`, id: "20260102T000000000Z", head: { seq: 5, entry_sha256: d(5) }, restores: [], copy: map(5), chain: true, held: true as boolean | null };
    const later = (o: { chain?: boolean; at?: Record<number, string> } = {}) => ({ name: `${ID}/20260103T000000000Z`, id: "20260103T000000000Z",
      head: { seq: 5, entry_sha256: "e".repeat(64) }, restores: [R], copy: map(5, o.at ?? { 4: R.entry_sha256, 5: "e".repeat(64) }), chain: o.chain ?? true });
    expect(backupRegression([earlier, later()], [c], ID)).toBeNull();
    // the later copy not a verified chain: no excuse
    expect(backupRegression([earlier, later({ chain: false })], [c], ID)).toMatchObject({ seq: 4, reason: "backup_regressed" });
    // the later copy not holding R: no excuse
    expect(backupRegression([earlier, later({ at: { 5: "e".repeat(64) } })], [c], ID)).toMatchObject({ seq: 5 });
    // R not explaining the earlier backup: it holds R, its copy is not a chain, or R cites a backup made after it
    expect(backupRegression([{ ...earlier, copy: map(5, { 4: R.entry_sha256 }) }, later()], [c], ID)).toMatchObject({ seq: 5 });
    expect(backupRegression([{ ...earlier, chain: false }, later()], [c], ID)).toMatchObject({ seq: 4 });
    expect(backupRegression([earlier, later()], [{ ...c, backup: `${ID}/20260102T120000000Z` }], ID)).toMatchObject({ seq: 4 });
    // review round 8, L1: an earlier manifest that records no held, or held: false, is never explained
    expect(backupRegression([{ ...earlier, held: null }, later()], [c], ID)).toMatchObject({ seq: 4 });
    expect(backupRegression([{ ...earlier, held: false }, later()], [c], ID)).toMatchObject({ seq: 4 });
  });

  // M1: the reviewer's N2 is the fourth P2 variant above; here the database function itself
  it("god_record_copy_break: null for the record's own rows (their text forms read back typed per column); the first entry whose digest, link or contiguity fails; refuses what it cannot read", async () => {
    const all = textRows(HONEST_ROWS);
    expect(await copyBreak(all)).toBeNull();
    expect(await copyBreak(all.slice(0, 3))).toBeNull();
    expect(await copyBreak([])).toBeNull();
    expect(Number(await copyBreak(all.map((x) => (x.seq === "3" ? { ...x, statement: "altered" } : x))))).toBe(3);   // a column the digest covers
    expect(Number(await copyBreak(all.map((x) => (x.seq === "2" ? { ...x, occurred_at: "2020-01-01 00:00:00+00" } : x))))).toBe(2);
    // the digest rewritten and the next entry's link fixed up: the digest computed from the row finds it
    expect(Number(await copyBreak(all.map((x) => (x.seq === "3" ? { ...x, entry_sha256: "9".repeat(64) } : x.seq === "4" ? { ...x, prev_sha256: "9".repeat(64) } : x))))).toBe(3);
    expect(Number(await copyBreak(all.map((x) => (x.seq === "4" ? { ...x, prev_sha256: "8".repeat(64) } : x))))).toBe(4);   // a link
    expect(Number(await copyBreak(all.filter((x) => x.seq !== "3")))).toBe(3);   // a gap
    expect(Number(await copyBreak([all[0], all[1], all[1], all[2]]))).toBe(2);   // a seq twice
    expect(Number(await copyBreak(all.map((x) => (x.seq === "2" ? { ...x, holder_id: "not-a-uuid" } : x))))).toBe(2);   // a text form its type does not read
    for (const bad of [null, {}, "x", [1], [{ ...all[0], seq: 1 }], [{ ...all[0], seq: "0" }], [{ ...all[0], seq: "1".repeat(19) }], [(({ carried: _c, ...rest }) => rest)(all[0])],
      [{ ...all[0], carried: {} }], [{ ...all[0], content_gone: false }]])
      await expect(copyBreak(bad), JSON.stringify(bad)).rejects.toThrow(/ERR_UNPROCESSABLE: the rows are a list of objects, each with every column of the GOD record/);
    for (const [role, ok] of [["anon", false], ["authenticated", false], ["service_role", true]] as const)
      expect((await q<{ ok: boolean }>(`select has_function_privilege($1, 'public.god_record_copy_break(jsonb)', 'EXECUTE') as ok`, [role])).rows[0].ok, role).toBe(ok);
  });
  it("god_record_copy_break reads the jsonb column carried as jsonb, not as a JSON string (as jsonb_populate_record would)", async () => {
    const out = await inTx(async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 0; ${ON}`);
      await q(`select append_god_entry('carried', jsonb_build_object('carried', jsonb_build_object('table', 'overrides', 'row', jsonb_build_object('a', 1))))`);
      const rows = textRows(await godRows());
      const populated = (await q<{ d: string }>(`select god_entry_sha256(jsonb_populate_record(null::god_record, $1::jsonb)) as d`, [JSON.stringify(rows[0])])).rows[0].d;
      return { rows, verdict: await copyBreak(rows), populated };
    });
    expect(out.rows[0].carried).toMatch(/^\{/);
    expect(out.verdict).toBeNull();
    expect(out.populated).not.toBe(out.rows[0].entry_sha256);
  });
  it("copyChainBreak: the cheap checks in JavaScript before the database's", async () => {
    const asked: unknown[] = [];
    const db = async (rows: unknown[]) => { asked.push(rows); return null; };
    const rows = copyRows(HONEST_ROWS.columns, HONEST_ROWS.rows)!;
    const head = { seq: rows.length, entry_sha256: rows[rows.length - 1].entry_sha256 };
    expect(await copyChainBreak(rows, head, db)).toBeNull();
    expect(asked).toHaveLength(1);
    expect(await copyChainBreak(rows.filter((x) => x.seq !== 3), head, db)).toBe(3);   // a gap
    expect(await copyChainBreak(rows.map((x) => (x.seq === 4 ? { ...x, prev_sha256: "8".repeat(64) } : x)), head, db)).toBe(4);   // a link
    expect(await copyChainBreak(rows.slice(0, -1), head, db)).toBe(head.seq);   // ends below the head
    expect(await copyChainBreak(rows, { ...head, entry_sha256: "7".repeat(64) }, db)).toBe(head.seq);   // the last row is not the head
    expect(await copyChainBreak(rows.map((x) => ({ ...x, text: null })), head, db)).toBe(1);   // a column missing from the copy
    expect(await copyChainBreak(rows.map((x) => ({ ...x, prev_sha256: null })), head, db)).toBe(1);   // no prev_sha256 column
    expect(await copyChainBreak([], { seq: 0, entry_sha256: ZERO_SHA256 }, db)).toBeNull();   // the empty record
    expect(asked).toHaveLength(1);
    expect(await copyChainBreak(rows, head, async () => "5")).toBe(5);   // the database's answer
    // every column the digest covers, and only those, travel to the database
    expect(Object.keys(rows[0].text!).sort()).toEqual([...GOD_RECORD_COLUMNS].sort());
  });
  it("prepareBackups: each copy verified once per file digest and head, then kept only as a map", async () => {
    const store = new MemoryStore(); const head = await headNow();
    store.backup("20260101T000000000Z", head, ID, { copy: true, held: true }); store.backup("20260102T000000000Z", head, ID, { copy: true, held: true });
    store.backup("20260103T000000000Z", await entryAt(3), ID, { records: [{ seq: 1, entry_sha256: "a".repeat(64) }] });
    let calls = 0;
    const prepared = await prepareBackups(await listBackups(store, ID), async () => { calls++; return null; });
    expect(calls).toBe(1);
    expect(prepared.map((b) => [b.chain, b.copy instanceof Map, b.chain_break])).toEqual([[true, true, null], [true, true, null], [false, true, 1]]);
    expect(await prepareBackups(prepared, async () => { throw new Error("not called again"); })).toEqual(prepared);
  });

  // M-A: the reviewer's N5
  it("N5: a snapshot shaped with a gap below its head is critical at every export that has it, and the nightly check warns of each such backup", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      await exp(transitionClient(), store, 1);
      const e2 = await exp(shaping(`delete from god_record where seq = 3;`), store, 2);
      const e3 = await exp(shaping(`delete from god_record where seq = 3;`), store, 3);
      return { e2, e3, check: await run(store) };
    });
    for (const e of [out.e2, out.e3]) {
      expect(e.god_record_not_chain).toEqual({ first_bad_seq: 3 });
      expect(exportReportAlert(e)).toMatchObject({ severity: "critical", summary: expect.stringMatching(/its own snapshot of the GOD record is not a verified chain from entry 1 to its head \(it fails at entry 3\)/) });
    }
    expect(out.check).toMatchObject({ r: { ok: true, warnings: [{ reason: "backup_not_chain", backups: [{ name: `${ID}/${out.e2.export_id}`, first_bad_seq: 3 }, { name: `${ID}/${out.e3.export_id}`, first_bad_seq: 3 }] }] },
      severity: "warning", summary: expect.stringContaining("backup_not_chain: backups whose own copy of the record is not a whole verified chain") });
  });

  // L-2: the newest earlier export that records a head
  it("the export compares with the newest earlier export that records a head; one whose manifest cannot be read is a retention error, kept and named", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const e1 = await exp(transitionClient(), store, 1);
      const h1 = await headNow();
      store.files.set(`exports/${ID}/20260102T000000000Z/manifest.json`, { bytes: new TextEncoder().encode(JSON.stringify({ export_id: "20260102T000000000Z" })), contentType: "application/json" });   // no head
      store.files.set(`exports/${ID}/20260102T120000000Z/manifest.json`, { bytes: new TextEncoder().encode("{not json"), contentType: "application/json" });
      const e3 = await exp(shaping(`delete from god_record where seq = ${h1.seq};`), store, 3);
      return { e1, h1, e3 };
    });
    expect(out.e3.god_record_regressed).toEqual({ backup: `${ID}/${out.e1.export_id}`, head: out.h1 });
    expect(out.e3.retention.error).toBe("kept 1 export whose manifest could not be read, for this run: 20260102T120000000Z");
    expect(exportReportAlert(out.e3)).toMatchObject({ severity: "critical", details: { retention_error: out.e3.retention.error } });
  });

  // L-3: the wording of a backup_regressed break, and a bound that took part in the reduction
  it("lowestBreak reports an exact minimum as a bound when a bound at or below it took part; the alert says the backups differ at or before that entry", () => {
    expect(lowestBreak([{ seq: 4 }, { seq: 6, bound: true as const }])).toEqual({ seq: 4 });
    expect(lowestBreak([{ seq: 4 }, { seq: 4, bound: true as const }])).toEqual({ seq: 4, bound: true });
    expect(lowestBreak([{ seq: 5 }, { seq: 3, bound: true as const }])).toEqual({ seq: 3, bound: true });
    expect(lowestBreak([])).toBeNull();
    const r = { head: { seq: 9, entry_sha256: "a".repeat(64) }, anchor: null, anchor_source: "none" as const, backup: null, ok: false, first_bad_seq: 4, first_bad_seq_bound: 4,
      reason: "backup_regressed" as const, break_backup: `${ID}/20260102T000000000Z`, break_earlier_backup: `${ID}/20260101T000000000Z` };
    expect(godCheckAlert(r, "2026-01-01T00:00:00.000Z", true).summary)
      .toBe(`the GOD record's chain is broken at or before entry 4 (the backups ${ID}/20260101T000000000Z and ${ID}/20260102T000000000Z differ at or before entry 4, and no confirmed restore explains it)`);
  });

  // L-4: god_record_check reads only seqs it can hold, and an earlier backup below the later one
  it("god_record_check refuses a break seq that is not a JSON number of at most 18 digits, and an earlier backup that does not sort below the backup", async () => {
    const call = (p: unknown) => q(`select god_record_check($1::jsonb) as r`, [JSON.stringify(p)]);
    const later = `${ID}/20260102T000000000Z`; const earlier = `${ID}/20260101T000000000Z`;
    for (const seq of ["3", 1e19, 1234567890123456789])
      await expect(call({ source: "none", restore_break: { seq, reason: "restore_unconfirmed" } }), String(seq)).rejects.toThrow(/ERR_UNPROCESSABLE: a restore break names/);
    for (const seq of ["3", 1e19, 1234567890123456789])
      await expect(call({ source: "none", backup_break: { seq, backup: later } }), String(seq)).rejects.toThrow(/ERR_UNPROCESSABLE: a backup break names the first entry that differs/);
    expect((await call({ source: "none", restore_break: { seq: 123456789012345678, reason: "restore_unconfirmed" } })).rows[0]).toMatchObject({ r: { ok: false } });
    for (const e of [later, `${ID}/20260103T000000000Z`])
      await expect(call({ source: "none", backup_break: { seq: 2, backup: later, earlier_backup: e, reason: "backup_regressed" } }), e).rejects.toThrow(/ERR_UNPROCESSABLE: a backup break is backup_not_contained, or backup_regressed/);
    expect((await call({ source: "none", backup_break: { seq: 2, backup: later, earlier_backup: earlier, reason: "backup_regressed" } })).rows[0]).toMatchObject({ r: { reason: "backup_regressed" } });
    // the new warning is one god_record_check echoes
    const w = [{ source: "backup", reason: "backup_not_chain", backups: [{ name: later, first_bad_seq: 3 }] }];
    expect((await call({ source: "none", warnings: w })).rows[0]).toMatchObject({ r: { ok: true, warnings: w } });
  });

  // L-5: the route's own time limit
  it("the nightly route declares its time limit, as the other long routes do", async () => {
    expect((await import("@/app/api/v1/ops/god-check/route")).maxDuration).toBe(800);
  });
});

describe("review round 6: the copy's columns in its key, a copy that does not parse, the closing rule, the snapshot's own verification, memory", () => {
  const ID = IDENTITY;
  const day = (d: number) => () => new Date(Date.UTC(2026, 0, d));
  const small = { halfHourly: 1, daily: 1 };
  const run = async (store: AnchorStore, retain?: { halfHourly?: number; daily?: number }) => {
    const n = notifier();
    const r = await runGodCheck(transitionClient() as never, n, { store, identity: ID, ...(retain ? { retain } : {}) });
    return { r, severity: n.sent[0]?.severity, summary: n.sent[0]?.summary };
  };
  async function inTx<T>(fn: () => Promise<T>): Promise<T> { await q("begin"); try { return await fn(); } finally { await q("rollback"); } }
  const append = async (n: number) => { for (let i = 0; i < n; i++) await q(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.stephen]); };
  type Rpc = (fn: string, args?: Record<string, unknown>) => Promise<unknown>;
  /** A client whose `fn` answers as `answer` says, the rest as the database does. */
  const wrapping = (answer: (fn: string, args: Record<string, unknown>, base: Rpc) => Promise<unknown> | undefined) => {
    const base = transitionClient() as unknown as { rpc: Rpc };
    return { ...base, rpc: async (fn: string, args: Record<string, unknown> = {}) => (await answer(fn, args, base.rpc.bind(base))) ?? base.rpc(fn, args) } as never;
  };
  /** export_snapshot sees `hide`, in a savepoint rolled back right after the snapshot (as in round 4's shaping). */
  const shaping = (hide: string) => wrapping(async (fn, args, rpc) => {
    if (fn !== "export_snapshot") return undefined;
    await q("savepoint shape"); await state.db!.exec(`${OFF} ${hide} ${ON}`);
    try { return await rpc(fn, args); } finally { await q("rollback to savepoint shape"); }
  });
  const exp = (c: unknown, store: MemoryExportStore, d: number, retain?: { halfHourly: number; daily: number }) =>
    runExport(c as never, store, { identity: ID, now: day(d), ...(retain ? { retain } : {}) });
  const manifestOf = (store: MemoryExportStore, id: string) => JSON.parse(new TextDecoder().decode(store.files.get(`exports/${ID}/${id}/manifest.json`)!.bytes));
  const kept = (store: MemoryExportStore) => [...new Set([...store.files.keys()].filter((p) => p.endsWith("/manifest.json")).map((p) => p.split("/")[2]))].sort();
  /** Two columns of the record swapped by name for the snapshot only: the same rows, under another order of column names. */
  const swap = (a: string, b: string) => `alter table god_record rename column ${a} to zz_swap; alter table god_record rename column ${b} to ${a}; alter table god_record rename column zz_swap to ${b};`;

  // F1: the reviewer's S3
  it("S3: two backups with the same records file and head but their columns in another order are verified apart: the permuted one warns backup_not_chain", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      await q(`select append_god_entry('act', jsonb_build_object('operation', 'set_aside', 'holder_id', $1::text, 'holder_kind', 'person'))`, [U.stephen]);
      const a = await exp(transitionClient(), store, 1);
      const b = await exp(shaping(swap("entry_kind", "operation")), store, 2);
      const table = (id: string) => manifestOf(store, id).tables.find((t: { name: string }) => t.name === "god_record");
      return { a, b, ta: table(a.export_id), tb: table(b.export_id), check: await run(store) };
    });
    // the same file and head, the columns named in another order
    expect(out.tb.sha256).toBe(out.ta.sha256);
    expect(manifestOf(store, out.b.export_id).god_record.head).toEqual(manifestOf(store, out.a.export_id).god_record.head);
    expect(out.tb.columns.map((c: { name: string }) => c.name)).not.toEqual(out.ta.columns.map((c: { name: string }) => c.name));
    expect(exportReportAlert(out.b)).toMatchObject({ severity: "critical" });
    // A first in the store: before F1, B took A's cached verdict and the check was a heartbeat
    expect(out.check).toMatchObject({ r: { ok: true, warnings: [{ reason: "backup_not_chain", backups: [{ name: `${ID}/${out.b.export_id}`, first_bad_seq: 1 }] }] }, severity: "warning" });
  });
  it("prepareBackups and listBackups key a copy on its file digest, its columns and its head", async () => {
    const store = new MemoryStore(); const head = await headNow();
    const swapped = HONEST_ROWS.columns.map((c) => (c === "entry_kind" ? "operation" : c === "operation" ? "entry_kind" : c));
    store.backup("20260101T000000000Z", head, ID, { copy: true, held: true });
    store.backup("20260102T000000000Z", head, ID, { rows: { columns: swapped, rows: HONEST_ROWS.rows.slice(0, head.seq) } });
    store.backup("20260103T000000000Z", head, ID, { rows: { columns: swapped, rows: HONEST_ROWS.rows.slice(0, head.seq) } });
    const files = [...store.files].filter(([p]) => p.endsWith("god_record.ndjson")).map(([, b]) => sha(b));
    expect(new Set(files).size).toBe(1);   // one file's bytes under two column orders
    for (const prepare of [async (cb: (rows: unknown[]) => Promise<null>) => prepareBackups(await listBackups(store, ID), cb), (cb: (rows: unknown[]) => Promise<null>) => listBackups(store, ID, cb)]) {
      const asked: unknown[] = [];
      const prepared = await prepare(async (rows) => { asked.push(rows); return null; });
      expect(asked).toHaveLength(2);   // the honest order once, the swapped order once (shared by the second and third)
      expect(prepared.map((b) => b.copy instanceof Map)).toEqual([true, true, true]);
    }
  });

  // F2: the reviewer's S3b
  it("S3b: a copy that reads with its digest but does not parse under its columns warns backup_not_chain, naming no entry", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      await q(`select append_god_entry('act', jsonb_build_object('operation', 'set_aside', 'statement', 'hello', 'holder_id', $1::text, 'holder_kind', 'person'))`, [U.stephen]);
      await exp(transitionClient(), store, 1);
      const b = await exp(shaping(swap("prev_sha256", "statement")), store, 2);
      const listed = (await listBackups(store as never, ID)).find((x) => x.id === b.export_id);
      return { b, listed, check: await run(store) };
    });
    expect(exportReportAlert(out.b)).toMatchObject({ severity: "critical" });
    expect(out.listed).toMatchObject({ copy: null, copy_unparsed: true });
    expect(out.check).toMatchObject({ r: { ok: true, warnings: [{ reason: "backup_not_chain", backups: [{ name: `${ID}/${out.b.export_id}`, first_bad_seq: null }] }] }, severity: "warning",
      summary: expect.stringContaining(`${ID}/${out.b.export_id} (does not read as the record's columns)`) });
    // a copy that cannot be read at all (missing, or another digest) is no such warning: its break is a bound, as before
    const missing = new MemoryStore(); missing.backup("20260101T000000000Z", await headNow(), ID, { records: [{ seq: 1, entry_sha256: "a".repeat(64) }] });
    missing.files.delete(`exports/${ID}/20260101T000000000Z/tables/god_record.ndjson`);
    expect((await run(missing)).r).not.toHaveProperty("warnings");
  });
  it("warningText words a backup_not_chain with no entry", () => {
    expect(warningText({ source: "backup", reason: "backup_not_chain", backups: [{ name: `${ID}/20260101T000000000Z`, first_bad_seq: null }, { name: `${ID}/20260102T000000000Z`, first_bad_seq: 3 }] }, null))
      .toBe(`backup_not_chain: backups whose own copy of the record is not a whole verified chain: ${ID}/20260101T000000000Z (does not read as the record's columns), ${ID}/20260102T000000000Z (from entry 3). Check how each was made`);
  });

  // F3: the closing rule, and the reviewer's "P2 recomputed"
  /** The restore entry at r rewritten into a grant, and every digest from r on computed again, so the snapshot is a verified chain without it. */
  const recompute = (r: number) => `do $$ declare g god_record; v_prev text; begin
    select entry_sha256 into v_prev from god_record where seq = ${r - 1};
    for g in select * from god_record where seq >= ${r} order by seq loop
      if g.seq = ${r} then g.entry_kind := 'grant'; g.operation := null; g.statement := null; g.cites_seq := null; g.subject_kind := null; g.subject_sha256 := null; g.holder_id := '${U.stephen}'; g.holder_kind := 'person'; end if;
      g.prev_sha256 := v_prev; g.entry_sha256 := god_entry_sha256(g);
      update god_record set entry_kind = g.entry_kind, operation = g.operation, statement = g.statement, cites_seq = g.cites_seq, subject_kind = g.subject_kind,
        subject_sha256 = g.subject_sha256, holder_id = g.holder_id, holder_kind = g.holder_kind, prev_sha256 = g.prev_sha256, entry_sha256 = g.entry_sha256 where seq = g.seq;
      v_prev := g.entry_sha256;
    end loop; end $$;`;
  it("P2 recomputed: a snapshot rewritten from the restore entry on, every digest computed again, is critical at its export (the closing rule), its manifest records held: false, and no restore explains it: the nightly check is critical on every run and the backup is kept", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      const R = h.seq + 1;
      await append(3);
      const real = await headNow();
      const shaped = await exp(shaping(recompute(R)), store, 2);
      const clean = await run(store);
      await state.db!.exec(`${OFF} delete from god_record where seq > ${R}; ${ON}`);
      const e3 = await exp(transitionClient(), store, 3);
      const tampered = await run(store);
      await exp(transitionClient(), store, 4, small);
      return { R, real, shaped, clean, e3, tampered, later: await run(store, small), kept: kept(store), r1 };
    });
    // the shaped snapshot is a verified chain, so only the closing rule finds it: the record does not hold its head, and they differ
    // first at the restore entry (god_record_first_difference over the snapshot's own entries; review round 7, L2)
    expect(out.shaped).not.toHaveProperty("god_record_not_chain");
    expect(out.shaped.god_record_not_held).toEqual({ head: { seq: out.real.seq, entry_sha256: expect.not.stringMatching(out.real.entry_sha256) }, first_bad_seq: out.R });
    expect(exportReportAlert(out.shaped)).toMatchObject({ severity: "critical",
      summary: expect.stringContaining(`but the GOD record does not hold its own snapshot's newest entry ${out.real.seq}: the snapshot and the record differ at entry ${out.R} `
        + `(the snapshot was shaped, or entries were removed from the record after it)`) });
    // its manifest records it (review round 7, L1), so the confirmed restore never explains that backup: a break on every run
    expect(manifestOf(store, out.shaped.export_id).god_record).toMatchObject({ head: out.shaped.god_record_not_held!.head, held: false, first_bad_seq: out.R });
    for (const r of [out.clean, out.tampered, out.later])
      expect(r).toMatchObject({ r: { ok: false, reason: "backup_not_contained", first_bad_seq: out.R, break_backup: `${ID}/${out.shaped.export_id}` }, severity: "critical" });
    expect(out.e3.god_record_regressed).toEqual({ backup: `${ID}/${out.shaped.export_id}`, head: expect.any(Object) });
    expect(exportReportAlert(out.e3)).toMatchObject({ severity: "critical" });
    expect(out.kept).toEqual(expect.arrayContaining([out.r1.export_id, out.shaped.export_id]));
  });
  // review round 7, L2: the reviewer's W1
  it("W1: the not_held alert names the first entry at which the record differs from the snapshot, not its head", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      const R = h.seq + 1;
      await append(3);
      return { R, shaped: await exp(shaping(recompute(R)), store, 2) };
    });
    expect(out.shaped.god_record_not_held!.first_bad_seq).toBe(out.R);
    expect(out.shaped.god_record_not_held!.head.seq).toBeGreaterThan(out.R);
    expect(exportReportAlert(out.shaped)!.summary).toMatch(new RegExp(`the snapshot and the record differ at entry ${out.R} \\(the snapshot was shaped, or entries were removed from the record after it\\)`));
    // when the first difference cannot be named, a bound: "at or before entry N"
    const other = new MemoryExportStore();
    const bound = await inTx(async () => {
      const r1 = await exp(transitionClient(), other, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      await append(3);
      const c = wrapping(async (fn, args, rpc) => {
        if (fn === "god_record_first_difference") return { data: null, error: { message: "the database answered 500", code: "XX000" } };
        if (fn !== "export_snapshot") return undefined;
        await q("savepoint shape"); await state.db!.exec(`${OFF} ${recompute(h.seq + 1)} ${ON}`);
        try { return await rpc(fn, args); } finally { await q("rollback to savepoint shape"); }
      });
      return exp(c, other, 2);
    });
    expect(bound.god_record_not_held).toMatchObject({ bound: true, first_bad_seq: expect.any(Number) });
    expect(exportReportAlert(bound)!.summary).toMatch(/the snapshot and the record differ at or before entry \d+ \(the snapshot was shaped/);
  });
  // review round 7, L1: an honest export records held: true and is quiet, also after a legitimate restore in place
  it("an honest export records held: true and stays quiet, also after a legitimate in-place restore from an older backup", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const e1 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      const e1check = await run(store);
      // an operator restores in place from that backup: the record truncated to its head, the restore entry appended
      await append(2);
      await state.db!.exec(`${OFF} delete from god_record where seq > ${h.seq}; ${ON}`);
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${e1.export_id}`, e1.manifest_sha256, h.seq, h.entry_sha256]);
      const e2 = await exp(transitionClient(), store, 2);
      return { e1, e1check, e2, e2check: await run(store) };
    });
    for (const e of [out.e1, out.e2]) {
      expect(manifestOf(store, e.export_id).god_record).toMatchObject({ held: true });
      expect(manifestOf(store, e.export_id).god_record).not.toHaveProperty("first_bad_seq");
      expect(e).not.toHaveProperty("god_record_not_held");
      expect(exportReportAlert(e)).toBeNull();
    }
    expect(out.e1check).toMatchObject({ r: { ok: true }, severity: "info" });
    expect(out.e2check).toMatchObject({ r: { ok: true }, severity: "info" });
  });
  // review round 7, M1: the reviewer's C1 and C1b, what the closing rule does not find
  it("C1: a record rewritten from just before the snapshot until the export holds the snapshot's head against it (one call later), then put back, is not found by the closing rule: the restore explains that backup, restore_below_backup repeats on every run, and the backups are kept", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      const R = h.seq + 1;
      await append(3);
      await q("savepoint commit_window"); await state.db!.exec(`${OFF} ${recompute(R)} ${ON}`);
      const shaped = await exp(transitionClient(), store, 2);
      await q("rollback to savepoint commit_window");   // the record put back after the export
      const clean = await run(store);
      await state.db!.exec(`${OFF} delete from god_record where seq > ${R}; ${ON}`);
      const e3 = await exp(transitionClient(), store, 3);
      const tampered = await run(store);
      await exp(transitionClient(), store, 4, small);
      return { R, r1, shaped, clean, e3, tampered, later: await run(store, small), kept: kept(store) };
    });
    // the snapshot and the record agreed when the export checked them
    expect(exportReportAlert(out.shaped)).toBeNull();
    expect(manifestOf(store, out.shaped.export_id).god_record).toMatchObject({ held: true });
    const explained = { reason: "restore_below_backup", restores: [{ restore_seq: out.R, differences: [{ backup: `${ID}/${out.shaped.export_id}` }] }] };
    for (const r of [out.clean, out.tampered, out.later]) expect(r).toMatchObject({ r: { ok: true, warnings: [explained] }, severity: "warning" });
    expect(exportReportAlert(out.e3)).toMatchObject({ severity: "warning" });
    expect(out.kept).toEqual(expect.arrayContaining([out.r1.export_id, out.shaped.export_id]));
  });
  it("C1b: a forged restore over a truncated record (no shaping): restore_below_backup repeats on every run, and the backups are kept", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await append(4);
      const e2 = await exp(transitionClient(), store, 2);
      const base = await run(store);
      await state.db!.exec(`${OFF} delete from god_record where seq > ${h.seq}; ${ON}`);
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      const e3 = await exp(transitionClient(), store, 3);
      const after = await run(store);
      await exp(transitionClient(), store, 4, small);
      return { h, r1, e2, base, e3, after, later: await run(store, small), kept: kept(store) };
    });
    expect(out.base).toMatchObject({ r: { ok: true }, severity: "info" });
    expect(exportReportAlert(out.e3)).toMatchObject({ severity: "warning" });
    const explained = { reason: "restore_below_backup", restores: [{ restore_seq: out.h.seq + 1, backup: `${ID}/${out.r1.export_id}`, differences: [{ backup: `${ID}/${out.e2.export_id}` }] }] };
    for (const r of [out.after, out.later]) expect(r).toMatchObject({ r: { ok: true, warnings: [explained] }, severity: "warning" });
    expect(out.kept).toEqual(expect.arrayContaining([out.r1.export_id, out.e2.export_id]));
  });
  // review round 8: the reviewer's D1, D2, D4 and D5
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /** export_snapshot sees `hide` (rolled back right after it), and the first god_record_uncontained call fails as `mode` says: an
   *  error, or an answer later than the run's call timeout (1000 ms, set by the test). */
  const forced = (hide: string, mode: "error" | "timeout") => {
    let first = true;
    return wrapping(async (fn, args, rpc) => {
      if (fn === "export_snapshot") {
        await q("savepoint shape"); await state.db!.exec(`${OFF} ${hide} ${ON}`);
        try { return await rpc(fn, args); } finally { await q("rollback to savepoint shape"); }
      }
      if (fn !== "god_record_uncontained" || !first) return undefined;
      first = false;
      if (mode === "error") return { data: null, error: { message: "canceling statement due to lock timeout", code: "55P03" } };
      await sleep(1500); return rpc(fn, args);
    });
  };
  /** The record itself rewritten by `hide` from just before export_snapshot until the first god_record_uncontained call returns
   *  (the export holding the snapshot's head against the record), then put back. */
  const narrow = (hide: string) => {
    let open = false;
    return wrapping(async (fn, args, rpc) => {
      if (fn === "export_snapshot") { await q("savepoint narrow"); await state.db!.exec(`${OFF} ${hide} ${ON}`); open = true; return rpc(fn, args); }
      if (fn !== "god_record_uncontained" || !open) return undefined;
      try { return await rpc(fn, args); } finally { open = false; await q("rollback to savepoint narrow"); }
    });
  };
  for (const mode of ["error", "timeout"] as const)
    it(`D1 (${mode}): when holding the snapshot's head against the record fails, the manifest records no held, the alert says no restore will ever explain this backup, and none does: critical on every run, the backup kept`, async () => {
      const store = new MemoryExportStore();
      const out = await inTx(async () => {
        const r1 = await exp(transitionClient(), store, 1);
        const h = await headNow();
        await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
        const R = h.seq + 1;
        await append(3);
        const shaped = await runExport(forced(recompute(R), mode), store, { identity: ID, now: day(2), callTimeoutMs: 1000 });
        await sleep(800);   // the late answer of the timed-out call settles before the next query
        const clean = await run(store);
        await state.db!.exec(`${OFF} delete from god_record where seq > ${R}; ${ON}`);
        const e3 = await exp(transitionClient(), store, 3);
        const tampered = await run(store);
        await exp(transitionClient(), store, 4, small);
        return { R, r1, shaped, manifest: manifestOf(store, shaped.export_id), clean, e3, tampered, later: await run(store, small), kept: kept(store) };
      });
      expect(out.shaped).not.toHaveProperty("god_record_not_held");
      expect(out.shaped.god_record_unverified).toMatch(mode === "error" ? /lock timeout; no restore will ever explain this backup$/ : /timed out after 1000 ms; no restore will ever explain this backup$/);
      expect(exportReportAlert(out.shaped)).toMatchObject({ severity: "critical",
        summary: expect.stringMatching(/the GOD record's own snapshot could not be verified: .+; no restore will ever explain this backup\. See the operator guide/) });
      expect(out.manifest.god_record).not.toHaveProperty("held");
      expect(out.manifest.god_record).not.toHaveProperty("first_bad_seq");
      // a manifest that records a head but no held counts as not held (review round 8, L1): the restore never explains it
      for (const r of [out.clean, out.tampered, out.later])
        expect(r).toMatchObject({ r: { ok: false, reason: "backup_not_contained", first_bad_seq: out.R, break_backup: `${ID}/${out.shaped.export_id}` }, severity: "critical" });
      expect(exportReportAlert(out.e3)).toMatchObject({ severity: "critical" });
      expect(out.kept).toEqual(expect.arrayContaining([out.r1.export_id, out.shaped.export_id]));
    });
  it("D2 (accepted residual): a record rewritten from just before the snapshot until the export holds the snapshot's head against it (one call later), then put back, is not found by the closing rule: the manifest records held: true, the restore explains that backup, restore_below_backup repeats on every run, and the backups are kept", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      const R = h.seq + 1;
      await append(3);
      const shaped = await exp(narrow(recompute(R)), store, 2);
      const clean = await run(store);
      await state.db!.exec(`${OFF} delete from god_record where seq > ${R}; ${ON}`);
      const e3 = await exp(transitionClient(), store, 3);
      const tampered = await run(store);
      await exp(transitionClient(), store, 4, small);
      return { R, r1, shaped, manifest: manifestOf(store, shaped.export_id), clean, e3, tampered, later: await run(store, small), kept: kept(store) };
    });
    expect(exportReportAlert(out.shaped)).toBeNull();
    expect(out.manifest.god_record).toMatchObject({ held: true });
    const explained = { reason: "restore_below_backup", restores: [{ restore_seq: out.R, differences: [{ backup: `${ID}/${out.shaped.export_id}` }] }] };
    for (const r of [out.clean, out.tampered, out.later]) expect(r).toMatchObject({ r: { ok: true, warnings: [explained] }, severity: "warning" });
    expect(exportReportAlert(out.e3)).toMatchObject({ severity: "warning" });
    expect(out.kept).toEqual(expect.arrayContaining([out.r1.export_id, out.shaped.export_id]));
  });
  it("D4: a backup whose manifest records held: false stays a break after the owner commits a rewrite of the record that matches it, at the entry its manifest records, and the retention keeps it", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1, small);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      const R = h.seq + 1;
      await append(3);
      const shaped = await exp(shaping(recompute(R)), store, 2, small);
      const manifest = manifestOf(store, shaped.export_id);
      const before = await run(store, small);
      await state.db!.exec(`${OFF} ${recompute(R)} ${ON}`);   // the record rewritten to match the shaped snapshot, and kept so
      const rewritten = await run(store, small);
      const reports = [];
      for (let d = 3; d <= 5; d++) reports.push(await exp(transitionClient(), store, d, small));
      return { R, shaped, manifest, before, rewritten, reports, after: await run(store, small), kept: kept(store) };
    });
    expect(out.manifest.god_record).toMatchObject({ held: false, first_bad_seq: out.R });
    expect(out.manifest.god_record).not.toHaveProperty("first_bad_seq_bound");
    const broken = { r: { ok: false, reason: "backup_not_contained", first_bad_seq: out.R, break_backup: `${ID}/${out.shaped.export_id}` }, severity: "critical" };
    expect(out.before).toMatchObject(broken);
    // the record now holds that backup's head, yet its manifest says the record did not when it was made (review round 8, L3)
    for (const r of [out.rewritten, out.after]) {
      expect(r).toMatchObject(broken);
      expect(r.r).not.toHaveProperty("first_bad_seq_bound");
    }
    // the retention keeps it, though the record holds its head and the small retention would remove it
    expect(out.kept).toContain(out.shaped.export_id);
    expect(out.kept).toContain(out.reports[2].export_id);
  });
  it("D5: when the first difference cannot be named, the manifest records first_bad_seq_bound: true, and the nightly check names it as a bound once the record is rewritten to match", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      const R = h.seq + 1;
      await append(3);
      const c = wrapping(async (fn, args, rpc) => {
        if (fn === "god_record_first_difference") return { data: null, error: { message: "the database answered 500", code: "XX000" } };
        if (fn !== "export_snapshot") return undefined;
        await q("savepoint shape"); await state.db!.exec(`${OFF} ${recompute(R)} ${ON}`);
        try { return await rpc(fn, args); } finally { await q("rollback to savepoint shape"); }
      });
      const shaped = await exp(c, store, 2);
      const manifest = manifestOf(store, shaped.export_id);
      await state.db!.exec(`${OFF} ${recompute(R)} ${ON}`);
      return { shaped, manifest, rewritten: await run(store) };
    });
    expect(out.shaped.god_record_not_held).toMatchObject({ bound: true });
    const n = out.shaped.god_record_not_held!.first_bad_seq;
    expect(out.manifest.god_record).toMatchObject({ held: false, first_bad_seq: n, first_bad_seq_bound: true });
    expect(out.rewritten).toMatchObject({ r: { ok: false, reason: "backup_not_contained", first_bad_seq: n, first_bad_seq_bound: n, break_backup: `${ID}/${out.shaped.export_id}` }, severity: "critical",
      summary: expect.stringContaining(`broken at or before entry ${n}`) });
  });
  // review round 7, L3: the reviewer's C4
  it("C4: an export whose snapshot has no god_record table while an earlier backup records a head is critical, and that backup is kept", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const e1 = await exp(transitionClient(), store, 1, small);
      await append(3);
      const headless = wrapping(async (fn, args, rpc) => {
        if (fn !== "export_snapshot") return undefined;
        await q("savepoint hl"); await state.db!.exec(`alter table god_record rename to god_record_hidden;`);
        try { return await rpc(fn, args); } finally { await q("rollback to savepoint hl"); }
      });
      const reps = [];
      // each manifest read as its export writes it (the small retention removes the headless ones that follow)
      for (let d = 2; d <= 4; d++) { const r = await exp(headless, store, d, small); reps.push({ ...r, manifest: manifestOf(store, r.export_id) }); }
      return { e1, reps, kept: kept(store) };
    });
    for (const r of out.reps) {
      expect(r.manifest.god_record).toEqual({ head: null });
      expect(r.god_record_missing).toEqual({ backup: `${ID}/${out.e1.export_id}`, head: expect.objectContaining({ seq: expect.any(Number) }) });
      expect(exportReportAlert(r)).toMatchObject({ severity: "critical",
        summary: expect.stringContaining(`but its snapshot has no GOD record table, while the earlier backup ${ID}/${out.e1.export_id} records the record's newest entry`) });
    }
    expect(out.kept).toContain(out.e1.export_id);
  });
  it("the closing rule is quiet for an honest export, also when entries are appended after the snapshot", async () => {
    const store = new MemoryExportStore();
    const r = await inTx(async () => exp(wrapping(async (fn, args, rpc) => {
      if (fn !== "export_snapshot") return undefined;
      const snap = await rpc(fn, args); await append(2); return snap;
    }), store, 1));
    expect(r).not.toHaveProperty("god_record_not_held");
    expect(r).not.toHaveProperty("god_record_unverified");
    expect(exportReportAlert(r)).toBeNull();
  });

  // F4: the own snapshot's verification, on its own
  for (const fn of ["god_record_copy_break", "god_record_uncontained"])
    it(`a failure of ${fn} on the export's own snapshot is critical as such, never a retention error`, async () => {
      const store = new MemoryExportStore();
      const r = await inTx(async () => {
        await exp(transitionClient(), store, 1);
        // the default retention removes nothing here, so the only such call is the one on the run's own snapshot
        return exp(wrapping(async (f) => (f === fn ? { data: null, error: { message: "the database answered 500", code: "XX000" } } : undefined)), store, 2);
      });
      expect(r.god_record_unverified).toMatch(/500/);
      expect(r.retention).not.toHaveProperty("error");
      expect(exportReportAlert(r)).toMatchObject({ severity: "critical", summary: expect.stringContaining("the GOD record's own snapshot could not be verified") });
      expect(exportReportAlert(r)!.details).not.toHaveProperty("retention_error");
    });

  // F5: memory at scale
  it("listBackups with chainBreak prepares each backup in its reading worker: at most READ_CONCURRENCY copies verified at a time, each key once, only maps kept", async () => {
    const store = new MemoryStore();
    const ids = Array.from({ length: 20 }, (_, i) => `202601${String(i + 1).padStart(2, "0")}T000000000Z`);
    ids.forEach((id, i) => { const d = sha(`e${i % 18}`); store.backup(id, { seq: 1, entry_sha256: d }, ID, { records: [{ seq: 1, entry_sha256: d, prev_sha256: ZERO_SHA256 }], allColumns: true }); });
    // the god_record files read whose chainBreak has not yet returned (review round 7, L4): a file read after its key's chainBreak
    // returned shares that answer and is not counted
    const digestOf = (path: string) => sha(`e${ids.indexOf(path.split("/")[2]) % 18}`);
    const open = new Map<string, string>(); const returned = new Set<string>(); let most = 0; let calls = 0;
    const read = store.read.bind(store);
    store.read = async (path: string) => {
      const bytes = await read(path);
      if (bytes && path.endsWith("/tables/god_record.ndjson") && !returned.has(digestOf(path))) { open.set(path, digestOf(path)); most = Math.max(most, open.size); }
      return bytes;
    };
    const prepared = await listBackups(store, ID, async (rows) => {
      calls++;
      await new Promise((r) => setTimeout(r, 5));
      const d = rows[0].entry_sha256!; returned.add(d);
      for (const [p, x] of open) if (x === d) open.delete(p);
      return null;
    });
    store.read = read;
    expect(calls).toBe(18);   // the two pairs with the same file, columns and head verified once each
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(READ_CONCURRENCY);
    expect(open.size).toBe(0);
    expect(prepared.every((b) => b.copy instanceof Map && b.chain === true && b.chain_break === null)).toBe(true);
    // a store whose god_record file is not the one its manifest records is never judged from another backup's bytes
    store.files.set(`exports/${ID}/${ids[19]}/tables/god_record.ndjson`, new TextEncoder().encode("x"));
    expect((await listBackups(store, ID, async () => null))[19]).toMatchObject({ copy: null, chain: false, chain_break: null });
  });
});
