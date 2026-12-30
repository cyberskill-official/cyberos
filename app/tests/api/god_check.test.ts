// T-GOD02-06 deciding evidence, the check (plan §6 row GOD-03; spec SPEC v0.18 §26 REQ-GOD-06, REQ-GOD-07; ADR-016 point 5; R-56;
// migration 0149): the nightly job GET /api/v1/ops/god-check verifies the GOD record's chain from its first entry against the anchor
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
// identity is T-GOD02-04a's, tested in tests/api/god_job_routes.test.ts: only the refusal is tested here). Review round 3: a restore explains only the backups that do
// not hold its entry (H1, the manifest's god_record.restores); the retention keeps every backup the record does not hold (H2); more
// than 4 backups kept only for a restore raise retention_pinned (M1); a break is named from the backup's own copy of the record, or
// as a bound (M2); manifests from before migration 0149 are skipped and counted (M3). Security-sensitive: reviewed at high effort.
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, res, state, serverMock, whole } from "./_harness";
import { U, withRollback } from "../db";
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
import { godCheckAlert, readGodRecordRows, READ_PAGE, resetNewestBackupCache, runGodCheck, type GodCheckRun } from "@/ops/godRecord";
import type { Alert } from "@/ops/alerts";
import { headIdentity } from "@/ops/journal";
import { GOD_RECORD_COLUMNS, GOD_RECORD_SQL, READ_CONCURRENCY, RESTORE_STATEMENT, ZERO_SHA256, backupRegression, checkGodRecord, checkRecord, citedLackingReceipt, exportIdTime, confirmRestore, listRestoreFiles, NO_STORE, NO_IDENTITY, installationIdentity, pinnedOtherwise,
  copyChainBreak, copyRows, firstDifference, godCheckInput, godEntryCanonical, godEntrySha256, listBackups, lowestBreak, manifestHead, manifestRestores,
  manifestHeldBreak, readRecordRows, receiptBytes, recordRestores, restoreCitation, restoreExplains, breakText, snapshotGodHead, snapshotGodRestores, supabaseIdentity, uncontainedAt, verifyChain,
  warningText, type AnchorStore, type CheckResult, type ConfirmedRestore, type GodHead, type RecordRow, type RestoreEntry, type StoredBackup,
  type WritableStore } from "../../installer/god-anchor.mjs";
import { exportReportAlert, planRetention, runExport } from "@/domain/export";
import { MemoryExportStore, plainRead } from "../mirror-fakes";
import { diagnose } from "../../installer/diagnostics.mjs";
import { PRIVILEGE_CATALOG } from "../../supabase/privilege-catalog";
import { RELEASE_MIGRATIONS } from "../installer/_installed";

const SECRET = "a-scheduler-secret-of-32-characters!";
const IDENTITY = "0123456789abcdef";
const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
const get = (bearer?: string) => new Request("http://test.local/api/v1/ops/god-check", { headers: bearer ? { authorization: `Bearer ${bearer}` } : {} });
const post = (url: string, body: unknown) => new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** The Blob store as the anchor reads it, in memory: files by path, each with its upload time (`times`; written files at `clock`).
 *  With `autoReceipts` (the default), the store also holds, under any identity it is asked for, a receipt for every restore entry the
 *  database holds when it is listed, uploaded at RECEIPT_TIME, as the restore tool's confirm step writes it (revision v0.26.4
 *  reading 2): the restore cases below are confirmed restores unless a test turns it off to test the receipts themselves. */
const RECEIPT_TIME = "2099-01-01T00:00:00.000Z";
class MemoryStore implements WritableStore {
  files = new Map<string, Uint8Array>();
  times = new Map<string, string>();
  clock = Date.UTC(2026, 5, 1);
  autoReceipts = true;
  private async synthesized(prefix: string): Promise<Map<string, Uint8Array>> {
    const out = new Map<string, Uint8Array>();
    const m = /^god-restores\/([0-9a-f]{16})\//.exec(prefix);
    if (!this.autoReceipts || !m) return out;
    for (const r of (await q<{ seq: string; entry_sha256: string; statement: string }>(`select seq::text, entry_sha256, statement from god_record where entry_kind = 'restore'`)).rows) {
      const c = restoreCitation({ seq: Number(r.seq), statement: r.statement, entry_sha256: r.entry_sha256 });
      if (!c) continue;
      out.set(`god-restores/${m[1]}/${r.seq}-${r.entry_sha256}.json`, receiptBytes({ seq: Number(r.seq), entry_sha256: r.entry_sha256, backup: c.backup,
        manifest_sha256: c.manifest_sha256, source_identity: null, identity: m[1] }));
    }
    return out;
  }
  async *list(prefix: string) {
    const extra = await this.synthesized(prefix);
    const all = new Map([...extra, ...this.files]);
    for (const path of [...all.keys()].sort()) if (path.startsWith(prefix))
      yield { path, uploaded_at: this.times.get(path) ?? (extra.has(path) && !this.files.has(path) ? RECEIPT_TIME : "2026-01-01T00:00:00.000Z") };
  }
  async read(path: string) {
    if (this.files.has(path)) return this.files.get(path)!;
    const m = /^(god-restores\/[0-9a-f]{16}\/)/.exec(path);
    return m ? (await this.synthesized(m[1])).get(path) ?? null : null;
  }
  async write(path: string, bytes: Uint8Array) {
    if (this.files.has(path)) throw new Error("This blob already exists");
    this.files.set(path, new Uint8Array(bytes)); this.times.set(path, new Date(this.clock += 1000).toISOString());
  }
  /** A backup's manifest recording `head` and the restore entries it holds (`restores`, none by default; null records no list, as
   *  a manifest before review round 3); with `records`, its own copy of the record as the god_record table file (seq, entry_sha256,
   *  and prev_sha256 when the rows carry it; with `allColumns`, every column of the record, the others a placeholder), its digest in
   *  the manifest; with `copy`, the record's own rows 1..head as the export writes them (every column's text form, from the snapshot
   *  before any test changed them, HONEST_ROWS), a verified chain ending at `head` (review round 4, M1; round 5, M1: a restore explains
   *  only a backup whose copy is one); with `rows`, those rows of the snapshot as the file. A null head writes no god_record at all (a
   *  manifest from before migration 0149), unless `godRecord` is set, which writes {head: null}. With `held`, the manifest records
   *  `god_record.held` as the 30-minute export does (review round 7, L1); a restore explains only a backup whose manifest records
   *  `held: true` (review round 8, L1). Answers its name and its manifest's SHA-256. */
  backup(id: string, head: GodHead | null, identity = IDENTITY, o: { restores?: GodHead[] | null; records?: Array<GodHead & { prev_sha256?: string }>; allColumns?: boolean;
    copy?: boolean; rows?: GodRows; godRecord?: boolean; held?: boolean } = {}) {
    const tables: unknown[] = [];
    if (o.copy && head && HONEST[head.seq - 1]?.entry_sha256 !== head.entry_sha256) throw new Error("copy: the head is not the record's own entry");
    // as the export writes every backup: its own copy of the record, by default whenever the head is one of the record's own first
    // entries (a backup whose copy cannot be read warns backup_not_chain; review round 2 of v0.26.4, M-1); copy: false writes none
    const own = head !== null && head.seq > 0 && HONEST[head.seq - 1]?.entry_sha256 === head.entry_sha256;
    const copy = o.copy ?? (own && !o.records && !o.rows);
    const full: GodRows | undefined = copy && head ? { columns: HONEST_ROWS.columns, rows: HONEST_ROWS.rows.slice(0, head.seq) } : o.rows;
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
    // every manifest records the installation it was made from (source_identity), as the export and the installer's backup write it
    const bytes = new TextEncoder().encode(JSON.stringify({ format: "cyberos/export/v1", export_id: id, source_identity: identity, tables, god_record }));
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
/** The confirm step as the restore runs it (revision v0.26.4 reading 2), for every restore entry the record holds now: the cited
 *  manifest's copy and the receipt under `identity`, uploaded right after the newest export in the store (the restore ran then). */
const confirmRestores = async (store: MemoryExportStore, identity = IDENTITY, copies = true) => {
  const ids = [...store.files.keys()].map((p) => /^exports\/[0-9a-f]{16}\/(\d{8}T\d{9}Z)\//.exec(p)?.[1]).filter((x): x is string => !!x);
  for (const r of (await q<{ seq: string; entry_sha256: string; statement: string }>(`select seq::text, entry_sha256, statement from god_record where entry_kind = 'restore'`)).rows) {
    const c = restoreCitation({ seq: Number(r.seq), statement: r.statement, entry_sha256: r.entry_sha256 })!;
    const path = `god-restores/${identity}/${r.seq}-${r.entry_sha256}.json`;
    if (store.files.has(path)) continue;
    store.clock = Math.max(store.clock, ...ids.map((id) => exportIdTime(id))) + 59_000;
    const manifest = await store.read(`exports/${c.backup}/manifest.json`);
    if (manifest && copies) await store.write(`god-restores/${identity}/${r.seq}-${r.entry_sha256}.manifest.json`, manifest, "application/json", false);
    await store.write(path, receiptBytes({ seq: Number(r.seq), entry_sha256: r.entry_sha256, backup: c.backup, manifest_sha256: c.manifest_sha256, source_identity: null, identity }), "application/json", false);
  }
};
/** The god_record table of export_snapshot(): its columns' names and its rows as their text forms, as the export writes them. */
type GodRows = { columns: string[]; rows: Array<Array<string | null>> };
const godRows = async (): Promise<GodRows> => {
  const t = (await q<{ t: { columns: Array<{ name: string }>; rows: Array<Array<string | null>> } }>(
    `select t from jsonb_array_elements(export_snapshot() -> 'tables') t where t ->> 'name' = 'god_record'`)).rows[0].t;
  return { columns: t.columns.map((c) => c.name), rows: t.rows };
};
/** A verified chain of `n` grant entries as a copy of the record holds it (every column's text form, each digest computed as
 *  append_god_entry computes it), and its digests. */
const chainOf = (n: number): GodRows & { digests: string[] } => {
  const rows: Array<Array<string | null>> = []; const digests: string[] = [];
  for (let seq = 1; seq <= n; seq++) {
    const t: Record<string, string | null> = Object.fromEntries(GOD_RECORD_COLUMNS.map((c) => [c, null]));
    Object.assign(t, { seq: String(seq), id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`, entry_kind: "grant", rule_codes: "{}",
      holder_id: "00000000-0000-4000-8000-000000000001", holder_kind: "person", occurred_at: "2026-01-01 00:00:00+00", content_gone: "false",
      prev_sha256: seq === 1 ? ZERO_SHA256 : digests[seq - 2] });
    t.entry_sha256 = godEntrySha256(t);
    digests.push(t.entry_sha256!); rows.push(GOD_RECORD_COLUMNS.map((c) => t[c]));
  }
  return { columns: GOD_RECORD_COLUMNS, rows, digests };
};
/** The record's head from its rows. */
const recordHeadOf = (rows: RecordRow[]): GodHead => ({ seq: rows[rows.length - 1].seq, entry_sha256: rows[rows.length - 1].entry_sha256 });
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
const OFF = `alter table god_record disable trigger god_record_no_change;`;
const ON = `alter table god_record enable always trigger god_record_no_change;`;
/** Runs `fn` in a transaction that is always rolled back. withRollback keeps the transaction on one connection. On the
 *  staging branch, a statement on another pool connection commits at once. Then a change to the GOD record stays (staging
 *  run 2026-12-09). Every transaction of this file goes through this function. */
async function inTx<T>(fn: () => Promise<T>): Promise<T> {
  let out!: T;
  await withRollback(state.db!, async () => { out = await fn(); });
  return out;
}
/** Runs `fn` after `change`, in a transaction that is always rolled back. The database's owner makes the change. Either the
 *  record's append-only trigger is off for it, or it is a restore (record_god_restore). Nothing prevents the change, and the
 *  chain finds it (R-56). */
const tampered = <T>(change: string, fn: () => Promise<T>): Promise<T> =>
  inTx(async () => { await state.db!.exec(`${OFF} ${change}; ${ON}`); return fn(); });
const check = (store: AnchorStore | null) => runGodCheck(transitionClient() as never, notifier(), { store, identity: store ? IDENTITY : null });
/** The installer's client over the same database (QueryDb). */
const installerDb = { query: (sql: string, params?: unknown[]) => q(sql, params) };
/** The installer's diagnostics' input for the release of every migration, with `store` under `id`. */
const diagnoseInput = (store: AnchorStore | null, id: string | null) => ({ manifest: { format: "x", version: "1.2.3", schema_version: RELEASE_MIGRATIONS[RELEASE_MIGRATIONS.length - 1].version, files: [] },
  migrations: RELEASE_MIGRATIONS, catalog: PRIVILEGE_CATALOG, values: { FIRST_OWNER_EMAIL: "owner@example.org" }, godStore: store, godIdentity: id });
/** The GOD record's answer of the installer's diagnostics, diagnose() itself; its "GOD record" check agrees with it. */
async function diagnosed(store: AnchorStore | null, id: string | null) {
  const d = await diagnose(installerDb, diagnoseInput(store, id));
  expect(d.checks.find((c) => c.name === "GOD record")!.ok).toBe(d.god_record!.ok);
  return d.god_record as { ok: boolean; first_bad_seq: number | null };
}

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
  it("the scheduler runs it: without a backup store the chain is verified and the run is critical (no store rule checked; reading 11), 500; an altered entry answers 500 naming it, with the critical alert logged", async () => {
    process.env.CRON_SECRET = SECRET;
    const logged = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    as(null);
    try {
      const ok = await res(godCheck(get(SECRET)));
      expect(ok).toMatchObject({ status: 500, body: { ok: true, head: await headNow(), anchor: null, anchor_source: "none", first_bad_seq: null, alerted: true,
        store_unreadable: "no backup store is configured (BLOB_READ_WRITE_TOKEN)" } });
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
    expect(godCheckAlert(ran(r[1]), "2026-01-01T00:00:00.000Z", false)).toMatchObject({ severity: "critical",
      summary: expect.stringMatching(/could not read the backup store \(no backup store is configured \(BLOB_READ_WRITE_TOKEN\)\), so no backup, restore or receipt rule was checked/) });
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
      // seq and cites_seq are bigint: node-postgres reads them as strings, PGlite as numbers
      const entry = (await q<{ seq: string; statement: string; cites_seq: string; subject_sha256: string; prev_sha256: string }>(`select * from god_record where entry_kind = 'restore'`)).rows
        .map((e) => ({ ...e, seq: Number(e.seq), cites_seq: Number(e.cites_seq) }));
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
      summary: expect.stringMatching(/restore_below_backup: the restore entry 3 \(from the backup [0-9a-f]+\/20260101T000000000Z\): 2 backups made after that backup and before its receipt record entries the record no longer holds \([0-9a-f]+\/20260101T120000000Z, [0-9a-f]+\/20260102T000000000Z\)/),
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
      expect(n.sent[0], what).toMatchObject({ severity: "critical", summary: expect.stringMatching(/a restore entry with no receipt under this installation.s identity, or whose cited manifest is missing, has another digest or records another head/) });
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
    expect(r.sent).toEqual([expect.objectContaining({ severity: "critical", summary: expect.stringMatching(/broken at entry 3 \(a restore entry with no receipt under this installation.s identity, or whose cited manifest is missing/) })]);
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
      await store.now("29990101T000000000Z");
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
      passed_over: [{ reason: "no_head" }, { reason: "no_head" }] }, { reason: "anchor_missing", head_seq: head.seq }] });
    expect(n2.sent[0]).toMatchObject({ severity: "warning", summary: expect.stringMatching(/the check is anchored at no backup, so the removal of the newest entries is not checked/) });
    // the installer's diagnostics read the same warnings
    expect(await checkGodRecord(installerDb, { store: none, identity: IDENTITY })).toMatchObject({ ok: true, warnings: [{ reason: "newest_backup_unusable" }, { reason: "anchor_missing" }] });
  });
});

describe("a check that could not run (review round 1, L3)", () => {
  it("a store that fails reports no store rule and is critical (reading 11); a database that fails sends a critical alert that the check could not run; the route answers 500", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken: AnchorStore = { list: () => ({ [Symbol.asyncIterator]: () => ({ next: async () => { throw new Error("store unreachable"); } }) }), read: async () => null };
    const n = notifier();
    const r = await runGodCheck(transitionClient() as never, n, { store: broken, identity: IDENTITY });
    expect(r).toMatchObject({ anchor: null, anchor_source: "none", store_unreadable: "the backup store could not be read: store unreachable", alerted: true });
    expect(r).not.toHaveProperty("warnings");
    expect(n.sent).toEqual([expect.objectContaining({ source: "god-check", severity: "critical",
      summary: expect.stringMatching(/^the GOD record check could not read the backup store \(the backup store could not be read: store unreachable\)/) })]);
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
      expect(await res(godCheck(get(SECRET)))).toMatchObject({ status: 500, body: { store_unreadable: "the backup store could not be read: store unreachable", alerted: true } });
    } finally {
      as(U.stephen); blob.store = null;
      if (urlBefore === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = urlBefore;
    }
  });
});

describe("the anchor's reading (app/installer/god-anchor.mjs)", () => {
  const entry = (o: Partial<RestoreEntry>): RestoreEntry => ({ seq: 3, entry_sha256: "d".repeat(64), statement: null, subject_sha256: null, cites_seq: 2, prev_sha256: "e".repeat(64), ...o });
  /** A record of `n` entries as the checks hold it after a plain read: entry i's digest `at[i]`, else a digest of its number; each
   *  restore entry in `restores` at its own seq. The rules of (a) to (c) read only these fields (the chain is verifyChain's, below). */
  const fakeRows = (n: number, at: Record<number, string> = {}, restores: RestoreEntry[] = []): RecordRow[] =>
    Array.from({ length: n }, (_, i) => {
      const seq = i + 1; const r = restores.find((x) => x.seq === seq);
      const text = Object.fromEntries(GOD_RECORD_COLUMNS.map((c) => [c, null])) as Record<string, string | null>;
      text.seq = String(seq); text.entry_kind = r ? "restore" : "grant";
      if (r) { text.statement = r.statement; text.subject_sha256 = r.subject_sha256; text.cites_seq = String(r.cites_seq); }
      const d = r ? r.entry_sha256 : at[seq] ?? sha(`entry ${seq}`);
      return { seq, entry_sha256: d, prev_sha256: r ? r.prev_sha256 : "0".repeat(64), text: { ...text, entry_sha256: d } };
    });
  /** The receipt the confirm step writes for `r` under `identity`, uploaded at the store's clock. */
  const receiptFor = async (store: MemoryStore, r: RestoreEntry, identity = IDENTITY) => {
    const c = restoreCitation(r)!;
    await store.write(`god-restores/${identity}/${r.seq}-${r.entry_sha256}.json`, receiptBytes({ seq: r.seq, entry_sha256: r.entry_sha256, backup: c.backup,
      manifest_sha256: c.manifest_sha256, source_identity: null, identity }));
  };
  /** The input, without the backup_not_chain warning for backups whose copy these hand-made fixtures never write (each names no
   *  god_record file): the rules tested here are others; that warning is pinned in review round 6's tests (M-1 of v0.26.4 round 2). */
  const input = async (store: MemoryStore | null, rows: RecordRow[]) => {
    const { breaks: _b, ...x } = await godCheckInput({ rows, store, identity: IDENTITY });
    const warnings = (x.warnings ?? []).filter((w) => !(w.reason === "backup_not_chain" && w.backups.every((b) => b.unreadable === true)));
    const { warnings: _w, ...rest } = x;
    return (warnings.length ? { ...rest, warnings } : rest) as typeof rest & { warnings?: typeof warnings };
  };
  /** A store holding only what a test writes: no synthesized receipts; its uploads in December 2026, after every backup here. */
  const fresh = () => { const st = new MemoryStore(); st.autoReceipts = false; st.clock = Date.UTC(2026, 11, 1); return st; };
  it("every restore entry is read, whatever its time: one with no receipt or no cited manifest is a break; without a store no rule is reported, and it says so", async () => {
    const store = fresh(); const b = store.backup("20260701T000000000Z", { seq: 5, entry_sha256: "f".repeat(64) });
    expect(await input(store, fakeRows(5, { 5: "f".repeat(64) }, [entry({})]))).toEqual({ anchor: { seq: 5, entry_sha256: "f".repeat(64) }, source: "backup", backup: b.name,
      restore_break: { seq: 3, reason: "restore_unconfirmed" } });
    expect(await input(null, fakeRows(5, {}, [entry({})]))).toEqual({ anchor: null, source: "none", backup: null, restore_break: null,
      store_unreadable: "no backup store is configured (BLOB_READ_WRITE_TOKEN)" });
    // the first restore entry that is not confirmed is the break, whatever comes after it
    const at = { seq: 2, entry_sha256: "e".repeat(64) }; const m = store.backup("20260101T000000000Z", at);
    const good = entry({ statement: `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`, subject_sha256: m.sha256 });
    const rows = fakeRows(9, { 2: at.entry_sha256 }, [entry({ seq: 9, cites_seq: 8 }), good, entry({ seq: 7, cites_seq: 6 })]);
    expect((await input(store, rows)).restore_break).toEqual({ seq: 3, reason: "restore_unconfirmed" });   // its manifest is there, its receipt is not
    await receiptFor(store, good);
    expect((await input(store, rows)).restore_break).toEqual({ seq: 7, reason: "restore_unconfirmed" });
  });
  it("every backup is held against the record: one the record does not hold is a break at the lowest first entry, unless a confirmed restore explains it", async () => {
    const store = fresh(); const at = { seq: 2, entry_sha256: chainOf(2).digests[1] };
    const m = store.backup("20260101T000000000Z", at);
    const old = { seq: 1, entry_sha256: chainOf(1).digests[0] }; const o = store.backup("20251201T000000000Z", old);   // made before the cited backup
    // the later backup's own copy: a chain holding both earlier heads, not the restore entry (3, "d..."), ending at its head
    const ch = chainOf(5); const digests = ch.digests;
    const later = { seq: 5, entry_sha256: digests[4] };
    const l = store.backup("20260701T000000000Z", later, IDENTITY, { rows: ch, held: true });
    const good = entry({ statement: `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`, subject_sha256: m.sha256, prev_sha256: at.entry_sha256 });
    // no restore: both are breaks at entry 1, reported as a bound (the older one has no copy)
    expect(await input(store, fakeRows(5, { 2: at.entry_sha256 }))).toMatchObject({ backup_break: { seq: 1, bound: true }, source: "backup", backup: l.name });
    // the restore explains the later one (made after the backup it cites and before its receipt, its head at or above the restore
    // entry), not the older one
    await receiptFor(store, good);
    const restored = fakeRows(3, { 2: at.entry_sha256 }, [good]);
    expect(await input(store, restored)).toMatchObject({ anchor: at, source: "restore", backup: m.name, restore_break: null, backup_break: { seq: 1, backup: o.name, bound: true },
      warnings: [{ source: "restore", reason: "restore_below_backup", restores: [{ restore_seq: 3, backup: m.name, differences: [{ backup: l.name, head: later, first_bad_seq: 3 }] }] }] });
    // held by the record: neither a break nor a warning; the anchor is the newest backup's head, above the restore's
    const held = fakeRows(5, Object.fromEntries(digests.map((d, i) => [i + 1, d])));
    // (the restore's receipt stays in the store while the record no longer holds its entry: that receipt is a break, reading 1)
    expect(await input(store, held)).toEqual({ anchor: later, source: "backup", backup: l.name, restore_break: { seq: 3, reason: "restore_receipt_not_contained" } });
    const clean = fresh(); clean.backup("20260701T000000000Z", later, IDENTITY, { rows: ch, held: true });
    expect(await input(clean, held)).toEqual({ anchor: later, source: "backup", backup: `${IDENTITY}/20260701T000000000Z`, restore_break: null });
  });
  it("which backups a restore explains (readings 2, 7 and 10): its head at or above the restore entry, made after the cited backup by export id and before the receipt's first upload, not holding the restore entry, and its own copy a verified chain ending at its head; a manifest without the restores list or without held: true never; a restore from another installation's backup (its source_identity) explains any earlier own backup", () => {
    const R = { seq: 3, entry_sha256: "d".repeat(64) };
    const c: ConfirmedRestore = { restore_seq: 3, entry_sha256: R.entry_sha256, backup: `${IDENTITY}/20260101T000000000Z`, head: { seq: 2, entry_sha256: "e".repeat(64) },
      source_identity: IDENTITY, restores: [], receipt_at: Date.UTC(2026, 1, 1), first_at: Date.UTC(2026, 1, 1) };
    const h = (seq: number) => ({ seq, entry_sha256: "a".repeat(64) });
    /** A backup as listBackups gives it: its copy a map 1..head (`at` sets digests), `chain` whether it was verified as one. */
    const b = (id: string, head: GodHead | null, restores: GodHead[] | null = [], chain = true, at: Record<number, string> = {}): StoredBackup =>
      ({ name: `${IDENTITY}/${id}`, id, head, restores, chain, chain_break: null, records: null, has_god_record: true, held: true as boolean | null,
        copy: head ? new Map(Array.from({ length: head.seq }, (_, i) => [i + 1, i + 1 === head.seq ? head.entry_sha256 : at[i + 1] ?? sha(`entry ${i + 1}`)] as [number, string])) : null });
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(3)))).toBe(true);
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(2)))).toBe(false);   // below the restore entry
    expect(restoreExplains(c, IDENTITY, b("20260101T000000000Z", h(9)))).toBe(false);   // the cited backup itself
    expect(restoreExplains(c, IDENTITY, b("20251231T000000000Z", h(9)))).toBe(false);   // made before it
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", null))).toBe(false);
    // made at or after the receipt's first upload: never explained (reading 1); a carried receipt whose first upload is absent explains none (reading 7)
    expect(restoreExplains(c, IDENTITY, b("20260201T000000000Z", h(3)))).toBe(false);
    expect(restoreExplains(c, IDENTITY, b("20260131T235959999Z", h(3)))).toBe(true);
    expect(restoreExplains({ ...c, first_at: null }, IDENTITY, b("20260102T000000000Z", h(3)))).toBe(false);
    // a backup that holds the restore entry is never explained by it: its manifest's list has that seq and digest
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(5), [R]))).toBe(false);
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(5), [{ seq: 3, entry_sha256: "e".repeat(64) }]))).toBe(true);   // another entry at 3
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(5), null))).toBe(false);   // a headed manifest with no list
    // the copy must read and be a verified chain ending at the head, and must not hold the restore entry
    expect(restoreExplains(c, IDENTITY, { ...b("20260102T000000000Z", h(5)), copy: null })).toBe(false);   // no copy
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(5), [], false))).toBe(false);   // not a verified chain
    expect(restoreExplains(c, IDENTITY, b("20260102T000000000Z", h(5), [], true, { 3: R.entry_sha256 }))).toBe(false);   // the copy holds R (only its kind changed)
    // its manifest must record held: true: one that records no held, or held: false, is never explained
    expect(restoreExplains(c, IDENTITY, { ...b("20260102T000000000Z", h(5)), held: null })).toBe(false);
    expect(restoreExplains(c, IDENTITY, { ...b("20260102T000000000Z", h(5)), held: false })).toBe(false);
    // another installation's backup (its manifest's source_identity): every own id before the receipt is after it, still not one holding the entry
    const other = { ...c, backup: "fedcba9876543210/29990101T000000000Z", source_identity: "fedcba9876543210" };
    expect(restoreExplains(other, IDENTITY, b("20000101T000000000Z", h(3)))).toBe(true);
    expect(restoreExplains(other, IDENTITY, b("20000101T000000000Z", h(3), [R]))).toBe(false);
    // a backup named under another identity whose manifest records this installation as its source is this installation's own
    // (the source_identity decides, never the name: so only own backups made after it are explained, reading 2)
    expect(restoreExplains({ ...c, backup: "installer-backup/20260103T000000000Z" }, IDENTITY, b("20260102T000000000Z", h(3)))).toBe(false);
    expect(restoreExplains({ ...c, backup: "installer-backup/20260103T000000000Z" }, IDENTITY, b("20260104T000000000Z", h(3)))).toBe(true);
    expect(restoreCitation({ seq: 3, entry_sha256: R.entry_sha256, statement: `Restored from the backup ${c.backup} (manifest SHA-256 ${"b".repeat(64)}), whose newest GOD record entry is 2 (${"c".repeat(64)}).` }))
      .toEqual({ restore_seq: 3, entry_sha256: R.entry_sha256, backup: c.backup, identity: IDENTITY, export_id: "20260101T000000000Z", manifest_sha256: "b".repeat(64), head: { seq: 2, entry_sha256: "c".repeat(64) } });
    expect(restoreCitation({ seq: 3, statement: "anything else" })).toBeNull();
  });
  it("a statement that does not parse, or whose fields disagree with the entry's, is unconfirmed, receipt or not", async () => {
    const store = fresh(); const at = { seq: 2, entry_sha256: "e".repeat(64) }; const m = store.backup("20260101T000000000Z", at);
    const good = `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`;
    const ok = entry({ statement: good, subject_sha256: m.sha256 });
    await receiptFor(store, ok);
    expect(await input(store, fakeRows(3, { 2: at.entry_sha256 }, [ok]))).toMatchObject({ anchor: at, source: "restore" });
    for (const bad of [entry({ statement: `${good} `, subject_sha256: m.sha256 }), entry({ statement: good, subject_sha256: "0".repeat(64) }),
      entry({ statement: good, subject_sha256: m.sha256, cites_seq: 1 }), entry({ statement: good, subject_sha256: m.sha256, seq: 4 }),
      entry({ statement: good, subject_sha256: m.sha256, prev_sha256: "1".repeat(64) })])
    {
      // a store holding the receipt the bad entry's own number and digest name, and the cited manifest: still unconfirmed
      const st = fresh(); const mm = st.backup("20260101T000000000Z", at);
      expect(mm.sha256).toBe(m.sha256);
      await receiptFor(st, { ...bad, statement: good, subject_sha256: m.sha256 });
      expect(await input(st, fakeRows(bad.seq, { 2: at.entry_sha256 }, [bad])), JSON.stringify(bad)).toMatchObject({ restore_break: { seq: bad.seq, reason: "restore_unconfirmed" } });
    }
  });
  // v0.26.4 readings 1, 8 and 11: the receipt rules, computed in application code
  it("reading 1: a receipt whose entry the record no longer holds is a break (restore_receipt_not_contained), at the receipt's own number", async () => {
    const store = fresh(); const at = { seq: 2, entry_sha256: "e".repeat(64) }; const m = store.backup("20260101T000000000Z", at);
    const good = entry({ statement: `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`, subject_sha256: m.sha256, prev_sha256: at.entry_sha256 });
    await receiptFor(store, good);
    // the record holds the entry: confirmed, no break
    expect(await input(store, fakeRows(3, { 2: at.entry_sha256 }, [good]))).toMatchObject({ anchor: at, source: "restore", restore_break: null });
    // the entry gone from the record (a restore in place by other means, or a removal): the receipt is the evidence, and a break
    const r = await input(store, fakeRows(3, { 2: at.entry_sha256 }));
    expect(r).toMatchObject({ restore_break: { seq: 3, reason: "restore_receipt_not_contained" } });
    expect(checkRecord(fakeRows(3, { 2: at.entry_sha256 }), { ...r, anchor: null }).reason).toBe("chain");   // (the fake rows are no chain: the break text only)
    const asOnly = { anchor: null, source: "none" as const, backup: null, restore_break: r.restore_break };
    expect(checkRecord([], asOnly)).toMatchObject({ ok: false, first_bad_seq: 3, reason: "restore_receipt_not_contained" });
    expect(breakText({ reason: "restore_receipt_not_contained" } as never)).toMatch(/receipt/);
  });
  it("reading 8: a receipt replaced by a later confirmed restore below it is a warning (restore_receipt_superseded), never when the receipt is the later one", async () => {
    const at = { seq: 2, entry_sha256: "e".repeat(64) };
    const setup = async (oldFirst: boolean) => {
      const store = fresh(); const m = store.backup("20260101T000000000Z", at);
      const good = entry({ statement: `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`, subject_sha256: m.sha256, prev_sha256: at.entry_sha256 });
      // the earlier restore's receipt: entry 4, which the restore at 3 (citing head 2) went below
      const gone = { seq: 4, entry_sha256: "4".repeat(64) };
      const writeOld = () => store.write(`god-restores/${IDENTITY}/4-${gone.entry_sha256}.json`, receiptBytes({ seq: 4, entry_sha256: gone.entry_sha256, backup: m.name,
        manifest_sha256: m.sha256, source_identity: null, identity: IDENTITY }));
      if (oldFirst) { await writeOld(); await receiptFor(store, good); } else { await receiptFor(store, good); await writeOld(); }
      return input(store, fakeRows(3, { 2: at.entry_sha256 }, [good]));
    };
    const superseded = await setup(true);
    expect(superseded).toMatchObject({ restore_break: null, warnings: [{ source: "restore", reason: "restore_receipt_superseded", receipts: [{ seq: 4, by_restore_seq: 3 }] }] });
    expect(warningText(superseded.warnings![0] as never, null)).toMatch(/restore_receipt_superseded/);
    // the receipt uploaded after the restore that would replace it: not replaced by it, so a break
    expect(await setup(false)).toMatchObject({ restore_break: { seq: 4, reason: "restore_receipt_not_contained" } });
  });
  it("reading 8: only receipts under this installation's identity are read; a drill's receipt under its own identity never touches the check", async () => {
    const store = fresh(); const drill = "fedcba9876543210";
    await store.write(`god-restores/${drill}/4-${"4".repeat(64)}.json`, receiptBytes({ seq: 4, entry_sha256: "4".repeat(64), backup: `${IDENTITY}/20260101T000000000Z`,
      manifest_sha256: "b".repeat(64), source_identity: IDENTITY, identity: drill }));
    store.backup("20260101T000000000Z", { seq: 2, entry_sha256: "e".repeat(64) });
    expect(await input(store, fakeRows(2, { 2: "e".repeat(64) }))).toEqual({ anchor: { seq: 2, entry_sha256: "e".repeat(64) }, source: "backup",
      backup: `${IDENTITY}/20260101T000000000Z`, restore_break: null });
  });
  it("reading 7: a carried receipt's first upload is read under the identity its bytes name; absent, it explains no backup", async () => {
    const store = fresh(); const at = { seq: 2, entry_sha256: "e".repeat(64) }; const src = "fedcba9876543210";
    const m = store.backup("20260101T000000000Z", at, src);
    const good = entry({ statement: `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`, subject_sha256: m.sha256, prev_sha256: at.entry_sha256 });
    const bytes = receiptBytes({ seq: 3, entry_sha256: good.entry_sha256, backup: m.name, manifest_sha256: m.sha256, source_identity: null, identity: src });
    await store.write(`god-restores/${IDENTITY}/3-${good.entry_sha256}.json`, bytes);   // carried here; its original under src is absent
    const files = await listRestoreFiles(store, IDENTITY);
    expect(await confirmRestore(store, IDENTITY, good, files)).toMatchObject({ restore_seq: 3, first_at: null });
    await store.write(`god-restores/${src}/3-${good.entry_sha256}.json`, bytes);
    const c = await confirmRestore(store, IDENTITY, good, files);
    expect(c!.first_at).toBe(Date.parse(store.times.get(`god-restores/${src}/3-${good.entry_sha256}.json`)!));
    expect(c!.receipt_at).toBe(Date.parse(store.times.get(`god-restores/${IDENTITY}/3-${good.entry_sha256}.json`)!));
  });
  it("reading 11: a record with entries and no usable backup or confirmed restore warns anchor_missing; a store that cannot be read reports no rule, and the job is critical", async () => {
    const store = fresh();
    expect(await input(store, fakeRows(5))).toEqual({ anchor: null, source: "none", backup: null, restore_break: null,
      warnings: [{ source: "backup", reason: "anchor_missing", head_seq: 5 }] });
    expect(await input(store, [])).toEqual({ anchor: null, source: "none", backup: null, restore_break: null });
    expect(warningText({ source: "backup", reason: "anchor_missing", head_seq: 5 } as never, null)).toMatch(/anchor_missing/);
    // a store that fails: no anchor, no break, no warning, and why
    const down = { list: () => { throw new Error("down"); }, read: async () => { throw new Error("down"); } } as unknown as AnchorStore;
    expect(await godCheckInput({ rows: fakeRows(5), store: down, identity: IDENTITY })).toEqual({ anchor: null, source: "none", backup: null, restore_break: null, breaks: [],
      store_unreadable: "the backup store could not be read: down" });
    const n = notifier();
    const r = await runGodCheck(transitionClient() as never, n, { store: down, identity: IDENTITY });
    expect(r).toMatchObject({ store_unreadable: "the backup store could not be read: down", anchor: null, alerted: true });
    expect(n.sent[0]).toMatchObject({ severity: "critical", summary: expect.stringMatching(/^the GOD record check could not read the backup store \(the backup store could not be read: down\)/) });
    // without a store at all: the same, critical
    const n2 = notifier();
    expect(await runGodCheck(transitionClient() as never, n2, { store: null, identity: null })).toMatchObject({ store_unreadable: NO_STORE, alerted: true });
    expect(n2.sent[0]).toMatchObject({ severity: "critical" });
  });
  it("reading 11: retention pins only cited exports of restores lacking their receipt or their manifest copy", async () => {
    const at = { seq: 2, entry_sha256: "e".repeat(64) };
    const store = fresh(); const m = store.backup("20260101T000000000Z", at);
    const good = entry({ statement: `Restored from the backup ${m.name} (manifest SHA-256 ${m.sha256}), whose newest GOD record entry is 2 (${at.entry_sha256}).`, subject_sha256: m.sha256, prev_sha256: at.entry_sha256 });
    const lacking = async () => [...citedLackingReceipt([good], IDENTITY, await listRestoreFiles(store, IDENTITY)).keys()];
    expect(await lacking()).toEqual(["20260101T000000000Z"]);   // neither
    await receiptFor(store, good);
    expect(await lacking()).toEqual(["20260101T000000000Z"]);   // the receipt, no copy
    await store.write(`god-restores/${IDENTITY}/3-${good.entry_sha256}.manifest.json`, store.files.get(`exports/${IDENTITY}/20260101T000000000Z/manifest.json`)!);
    expect(await lacking()).toEqual([]);   // both: no longer pinned for it
    // a restore citing another installation's backup pins nothing of this one
    expect([...citedLackingReceipt([{ ...good, statement: good.statement!.replace(IDENTITY, "fedcba9876543210") }], IDENTITY, await listRestoreFiles(store, IDENTITY)).keys()]).toEqual([]);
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
    ["the installer's diagnostics", (store, id) => diagnosed(store, id)],
    ["the GOD record export's manifest", async () => { as(U.stephen); resetNewestBackupCache(); return (await res(godExportRoute(get()))).body.manifest.god_record; }],
    ["the complete archive's manifest", async () => {
      as(U.stephen); resetNewestBackupCache();
      const r = await whole(res(exportsRoute(post("/api/v1/exports", { kind: "project-archive", scope: { projectId: state.project }, requestId: randomUUID() }))));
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
    await expect(call({ source: "elsewhere", anchor: null })).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: the anchor's source is backup, restore or none/);
    await expect(call({ anchor: a })).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: an anchor names its source, and the source none names no anchor/);
    await expect(call({ source: "backup", anchor: null })).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: an anchor names its source/);
    for (const rb of [{ seq: 0, reason: "restore_unconfirmed" }, { seq: "x", reason: "restore_unconfirmed" }, { seq: 3, reason: "chain" }, { seq: 3 }, "3", 3, [], true])
      await expect(call({ source: "none", restore_break: rb }), JSON.stringify(rb)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: a restore break names the restore entry's seq and the reason restore_unconfirmed/);
    for (const backup of ["no-slash", "ABC/20260101T000000000Z", "abc/2026-01-01"])
      await expect(call({ source: "backup", anchor: a, backup }), backup).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: a backup is named <identity>\/<export id>/);
    await expect(call({ source: "backup", anchor: { seq: -1, entry_sha256: "a".repeat(64) } })).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: an anchor is a seq of 0 or more/);
    // the anchor's digest malformed (review round 2, L-b): too short, upper case, not hex, missing, not a string; a seq that is no whole number
    for (const anchor of [{ seq: 1, entry_sha256: "a".repeat(63) }, { seq: 1, entry_sha256: "A".repeat(64) }, { seq: 1, entry_sha256: "g".repeat(64) },
      { seq: 1 }, { seq: 1, entry_sha256: 5 }, { seq: 1.5, entry_sha256: "a".repeat(64) }, { seq: "1", entry_sha256: "a".repeat(64) }])
      await expect(call({ source: "backup", anchor }), JSON.stringify(anchor)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: an anchor is a seq of 0 or more/);
    for (const bb of [{ seq: 0, backup: `${IDENTITY}/20260101T000000000Z` }, { seq: 3 }, { seq: 3, backup: "bad" }, "x", 3])
      await expect(call({ source: "none", backup_break: bb }), JSON.stringify(bb)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: a backup break names the first entry that differs/);
    for (const warnings of ["x", {}, [1], [{}], [{ reason: "something_else" }], [{ reason: 3 }]])
      await expect(call({ source: "none", warnings }), JSON.stringify(warnings)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: the warnings are a list of objects, each with a known reason/);
    await expect(call([])).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: the check takes an object/);
    // a well-formed input is read; warnings are echoed, a backup break named
    expect((await call({ source: "none" })).rows[0].r).not.toHaveProperty("warnings");
    expect((await call({ source: "none", warnings: [] })).rows[0].r).not.toHaveProperty("warnings");
    const w = [{ source: "backup", reason: "backup_unusable", backups: [{ name: `${IDENTITY}/20260101T000000000Z`, reason: "no_head" }] }];
    expect((await call({ source: "none", restore_break: null, warnings: w })).rows[0]).toMatchObject({ r: { ok: true, anchor_source: "none", warnings: w } });
    expect((await call({ source: "none", backup_break: { seq: 2, backup: `${IDENTITY}/20260101T000000000Z` } })).rows[0])
      .toMatchObject({ r: { ok: false, first_bad_seq: 2, reason: "backup_not_contained", break_backup: `${IDENTITY}/20260101T000000000Z` } });
  });
  it("uncontainedAt and firstDifference (in application code): where the record is known to differ from a head it does not hold, and the first entry at which it differs from a copy; a backup of an empty record is held", async () => {
    const rows = await readRecordRows(installerDb); const record = new Map(rows.map((r) => [r.seq, r.entry_sha256]));
    const head = await headNow();
    expect(uncontainedAt(record, { seq: 0, entry_sha256: "c".repeat(64) })).toBe(1);
    expect(uncontainedAt(record, { seq: 2, entry_sha256: "a".repeat(64) })).toBe(2);
    expect(uncontainedAt(record, { seq: head.seq + 5, entry_sha256: "b".repeat(64) })).toBe(head.seq + 1);
    expect(firstDifference(record, new Map(record))).toBeNull();
    expect(firstDifference(record, new Map([...record].filter(([k]) => k <= 2)))).toBeNull();
    expect(firstDifference(record, new Map([...record].map(([k, v]) => [k, k === 3 ? "a".repeat(64) : v])))).toBe(3);
    expect(firstDifference(record, new Map([...record, [head.seq + 1, "a".repeat(64)]]))).toBe(head.seq + 1);
  });
});

describe("two derivations of the record's integrity, tested equal (revision v0.26.4 readings 3 and 4; DEC-248 clause 2)", () => {
  it("the canonical form and digest in application code equal god_entry_canonical and god_entry_sha256 on every entry, including the restore, override and correction kinds and a carried value", async () => {
    // entries of the kinds that carry the other columns: an act's (rule codes, approver, subject), a carried override's (jsonb), a restore
    await tampered(`select append_god_entry('carried', jsonb_build_object('rule_codes', array['C-01','C-02 "q"'], 'approver_id', '${U.stephen}',
        'subject_kind', 'lesson', 'subject_id', '${randomUUID()}', 'statement', E'line one\nline "two" \u00e9 x\\\\y', 'carried', '{"b": [1, 2.50, null], "a": {"z": "\u00e9"}}'::jsonb,
        'content_gone', true, 'cites_seq', 2, 'before_sha256', '${"b".repeat(64)}', 'subject_sha256', '${"c".repeat(64)}'))`, async () => {
      // the session's time zone is not UTC: the text forms carry the offset, and both derivations render UTC
      await state.db!.exec("set local timezone = 'Asia/Ho_Chi_Minh'");
      const rows = await readRecordRows(installerDb);
      expect(rows.find((r) => r.text.entry_kind === "carried")!.text.occurred_at).toMatch(/\+07$/);
      const sql = (await q<{ seq: string; c: string; d: string }>(`select seq::text, god_entry_canonical(g)::text as c, god_entry_sha256(g) as d from god_record g order by seq`)).rows;
      expect(rows.length).toBeGreaterThan(5);
      for (const r of rows) {
        const s = sql.find((x) => Number(x.seq) === r.seq)!;
        expect(godEntryCanonical(r.text), `entry ${r.seq}`).toBe(s.c);
        expect(godEntrySha256(r.text), `entry ${r.seq}`).toBe(s.d);
        expect(godEntrySha256(r.text), `entry ${r.seq}`).toBe(r.entry_sha256);
      }
      expect(verifyChain(rows, recordHeadOf(rows))).toBeNull();
    });
  });
  it("verifyChain answers as verify_god_chain on the same record and anchors: clean, an altered entry, a removed middle entry, the newest removed, a gap, an anchor past the end or of another digest", async () => {
    const head = await headNow(); const two = await entryAt(2);
    const anchors: Array<GodHead | null> = [null, head, two, { seq: 0, entry_sha256: ZERO_SHA256 }, { seq: 0, entry_sha256: "a".repeat(64) },
      { seq: head.seq + 3, entry_sha256: "a".repeat(64) }, { seq: 2, entry_sha256: "a".repeat(64) }];
    for (const change of ["select 1", "update god_record set statement = 'altered' where seq = 2", "delete from god_record where seq = 3",
      `delete from god_record where seq > ${head.seq - 2}`, "update god_record set prev_sha256 = repeat('1', 64) where seq = 4"])
      await tampered(change, async () => {
        const rows = await readRecordRows(installerDb);
        for (const a of anchors) {
          const db = (await q<{ r: string | null }>(`select verify_god_chain($1::bigint, $2)::text as r`, [a?.seq ?? null, a?.entry_sha256 ?? null])).rows[0].r;
          expect(verifyChain(rows, a), `${change} / ${JSON.stringify(a)}`).toBe(db === null ? null : Number(db));
        }
      });
  });
  it("checkRecord answers as god_record_check on the same input, every break reason and the bound included; a replaced verify_god_chain does not change the job's or the diagnostics' answer", async () => {
    const head = await headNow(); const two = await entryAt(2);
    const name = `${IDENTITY}/20260101T000000000Z`; const earlier = `${IDENTITY}/20251201T000000000Z`;
    const inputs = [
      { anchor: null, source: "none", backup: null, restore_break: null },
      { anchor: head, source: "backup", backup: name, restore_break: null },
      { anchor: two, source: "restore", backup: name, restore_break: { seq: 3, reason: "restore_receipt_not_contained" } },
      { anchor: head, source: "backup", backup: name, restore_break: { seq: 4, reason: "restore_unconfirmed" }, backup_break: { seq: 2, backup: name, reason: "backup_not_held", bound: true } },
      { anchor: head, source: "backup", backup: name, restore_break: null, backup_break: { seq: 3, backup: name, reason: "backup_regressed", earlier_backup: earlier } },
      { anchor: head, source: "backup", backup: name, restore_break: null, backup_break: { seq: 5, backup: name, reason: "backup_not_contained" },
        warnings: [{ source: "backup", reason: "anchor_missing", head_seq: 3 }, { source: "restore", reason: "restore_receipt_superseded", receipts: [] }] },
      { anchor: null, source: "none", backup: null, restore_break: null, store_unreadable: "the backup store could not be read: down" },
    ] as const;
    for (const change of ["select 1", "update god_record set statement = 'altered' where seq = 2"])
      await tampered(change, async () => {
        const rows = await readRecordRows(installerDb);
        for (const input of inputs) {
          const db = (await q<{ r: unknown }>(`select god_record_check($1::jsonb) as r`, [JSON.stringify(input)])).rows[0].r;
          expect(checkRecord(rows, input as never), `${change} / ${JSON.stringify(input)}`).toEqual(db);
        }
      });
    // the database refuses a store_unreadable input that still names an anchor or a break
    await expect(q(`select god_record_check($1::jsonb)`, [JSON.stringify({ anchor: head, source: "backup", backup: name, restore_break: null, store_unreadable: "x" })]))
      .rejects.toThrow(/store_unreadable is a sentence, with no anchor/);
    // a database owner who replaces verify_god_chain to answer clean changes neither the nightly job's answer nor the diagnostics' (G3);
    // the diagnostics as the installer runs them: diagnose() itself (review round 1 of v0.26.4, H1)
    const store = new MemoryStore(); store.backup("20260101T000000000Z", head);
    await tampered(`update god_record set statement = 'altered' where seq = 2;
      create or replace function verify_god_chain(p_anchor_seq bigint, p_anchor_sha256 text) returns bigint language sql as 'select null::bigint'`, async () => {
      expect((await q<{ r: unknown }>(`select verify_god_chain(null, null) as r`)).rows[0].r).toBeNull();
      expect(ran(await check(store))).toMatchObject({ ok: false, first_bad_seq: 2, reason: "chain" });
      expect(await diagnosed(store, IDENTITY)).toMatchObject({ ok: false, first_bad_seq: 2, reason: "chain" });
    });
  });
  it("the diagnostics run the check whenever the named release has the GOD record: each record helper function dropped or replaced to answer clean leaves diagnose()'s answer as it was, and a record that cannot be read fails the check (review round 1 of v0.26.4, H1)", async () => {
    const head = await headNow();
    const store = new MemoryStore(); store.backup("20260101T000000000Z", head);
    const clean = await diagnosed(store, IDENTITY);
    expect(clean).toMatchObject({ ok: true, first_bad_seq: null });
    const altered = await tampered(`update god_record set statement = 'altered' where seq = 2`, () => diagnosed(store, IDENTITY));
    expect(altered).toMatchObject({ ok: false, first_bad_seq: 2, reason: "chain" });
    const helpers: Array<[string, string]> = [
      ["god_record_check(jsonb)", `create or replace function god_record_check(p jsonb) returns jsonb language sql as $f$select '{"ok": true, "first_bad_seq": null}'::jsonb$f$`],
      ["verify_god_chain(bigint, text)", `create or replace function verify_god_chain(p_anchor_seq bigint, p_anchor_sha256 text) returns bigint language sql as 'select null::bigint'`],
      ["god_record_head()", `create or replace function god_record_head() returns table (seq bigint, entry_sha256 text) language sql as $f$select 0::bigint, repeat('0', 64)$f$`],
      ["god_entry_sha256(god_record)", `create or replace function god_entry_sha256(r god_record) returns text language sql as $f$select r.entry_sha256$f$`],
      ["god_entry_canonical(god_record)", `create or replace function god_entry_canonical(r god_record) returns jsonb language sql as $f$select '{}'::jsonb$f$`],
    ];
    const job = (r: GodCheckRun) => { const x = ran(r); return { ok: x.ok, first_bad_seq: x.first_bad_seq, reason: x.reason }; };
    const jobClean = job(await check(store));
    expect(jobClean).toEqual({ ok: true, first_bad_seq: null, reason: null });
    for (const [fn, replaced] of helpers)
      for (const [how, change] of [["dropped", `drop function ${fn} cascade`], ["replaced", replaced]] as const) {
        // the release still names the GOD record (its migrations hold 0146 and later): the check runs, from the plain read, whatever the database's functions answer
        expect(await tampered(change, () => diagnosed(store, IDENTITY)), `${fn} ${how}`).toEqual(clean);
        expect(await tampered(`update god_record set statement = 'altered' where seq = 2; ${change}`, () => diagnosed(store, IDENTITY)), `${fn} ${how}, an entry altered`).toEqual(altered);
        // the nightly job alike (AC-GOD-03, review round 2 of v0.26.4, L-1): the helpers made to report intact change none of its answers
        expect(await tampered(change, async () => job(await check(store))), `the job, ${fn} ${how}`).toEqual(jobClean);
        expect(await tampered(`update god_record set statement = 'altered' where seq = 2; ${change}`, async () => job(await check(store))), `the job, ${fn} ${how}, an entry altered`)
          .toEqual({ ok: false, first_bad_seq: 2, reason: "chain" });
      }
    // the record itself gone: the check could not run, a failed check, never skipped
    const d = await inTx(async () => { await state.db!.exec("drop table god_record cascade"); return diagnose(installerDb, diagnoseInput(store, IDENTITY)); });
    expect(d.god_record).toMatchObject({ ok: false, could_not_run: expect.stringMatching(/42P01/) });
    expect(d.checks.find((c) => c.name === "GOD record")).toMatchObject({ ok: false, detail: expect.stringMatching(/^the check could not run/) });
    // a release before the GOD record: no check, whatever the database holds
    const before = RELEASE_MIGRATIONS.filter((m) => m.version < "0146");
    const old = await diagnose(installerDb, { ...diagnoseInput(store, IDENTITY), migrations: before, manifest: { format: "x", version: "1.0.0", schema_version: before[before.length - 1].version, files: [] } });
    expect(old.god_record).toBeNull();
    expect(old.checks.find((c) => c.name === "GOD record")).toBeUndefined();
  });
  it("diagnose() with a store and no installation identity fails the check, saying the identity cannot be derived (review round 1 of v0.26.4, M2)", async () => {
    const store = new MemoryStore(); store.backup("20260101T000000000Z", await headNow());
    const d = await diagnose(installerDb, diagnoseInput(store, null));
    expect(d.god_record).toMatchObject({ store_unreadable: NO_IDENTITY });
    expect(d.checks.find((c) => c.name === "GOD record")!.ok).toBe(false);
    expect(installationIdentity("https://sdd.example.org")).toBeNull();
    expect(installationIdentity("https://abcdefghijklmnopqrst.supabase.co")).toBe(supabaseIdentity("https://abcdefghijklmnopqrst.supabase.co"));
  });
  it("the plain read: the service role selects the record's rows and no client role does; the record stays append-only for the service role", async () => {
    for (const role of ["anon", "authenticated"])
      expect((await q<{ ok: boolean }>(`select has_table_privilege($1, 'public.god_record', 'SELECT') as ok`, [role])).rows[0].ok, role).toBe(false);
    expect((await q<{ ok: boolean }>(`select has_table_privilege('service_role', 'public.god_record', 'SELECT') as ok`)).rows[0].ok).toBe(true);
    for (const priv of ["INSERT", "UPDATE", "DELETE", "TRUNCATE"])
      expect((await q<{ ok: boolean }>(`select has_table_privilege('service_role', 'public.god_record', $1) as ok`, [priv])).rows[0].ok, priv).toBe(false);
    for (const fn of ["god_record_uncontained(jsonb)", "god_record_first_difference(jsonb)", "god_record_copy_break(jsonb)", "god_restore_entries()"])
      expect((await q<{ ok: boolean }>(`select to_regprocedure($1) is null as ok`, [`public.${fn}`])).rows[0].ok, fn).toBe(true);
    expect(GOD_RECORD_SQL).toMatch(/^select seq::text as seq, .* from public\.god_record order by seq$/);
  });
});

describe("every backup held against the record, the retention and the exports' warnings (review round 2)", () => {
  const OTHER = "fedcba9876543210";
  /** The job's answer and the alert's severity. */
  const run = async (store: AnchorStore) => { const n = notifier(); const r = await runGodCheck(transitionClient() as never, n, { store, identity: IDENTITY }); return { r, severity: n.sent[0]?.severity }; };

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
    const bare = new MemoryStore(); const bareHeld = bare.backup("20260102T000000000Z", head, IDENTITY, { copy: false });   // a manifest naming no god_record file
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
    // and the check's argument reads no time at all: the restore entries read from the record carry none (review round 3, L5)
    const restores = (await inTx(async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 2; ${ON}`);
      await q(`select record_god_restore($1, $2, 2, $3)`, [other.name, other.sha256, at.entry_sha256]);
      return recordRestores(await readRecordRows(installerDb)) as RestoreEntry[];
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
      await confirmRestores(store, IDENTITY, false);   // its receipt, not yet its manifest copy: the cited export stays pinned (reading 7)
      const report = await runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 3)), retain: { halfHourly: 1, daily: 1 } });
      return { report, after: await run(store) };
    });
    expect(r.report.retention).toMatchObject({ deleted: ["20260102T003000000Z"] });
    expect(r.report.retention.error).toBeUndefined();
    expect(store.files.has(`exports/${cited.name}/manifest.json`)).toBe(true);
    // the hand-made manifests name no copy of the record: the one kept warns backup_not_chain, as a copy that cannot be read (M-1 of
    // review round 2 of v0.26.4); nothing else
    expect(r.after).toMatchObject({ r: { ok: true, anchor_source: "backup", first_bad_seq: null, warnings: [{ reason: "backup_not_chain", backups: [{ name: cited.name, unreadable: true }] }] }, severity: "warning" });
    expect((r.after.r as CheckResult).warnings).toHaveLength(1);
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
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
      const report = await runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 3)), retain: { halfHourly: 1, daily: 1 } });
      return { report, after: await run(store) };
    });
    // a backup the record holds goes by the usual rule, and so does the cited one once the restore's receipt and manifest copy exist (reading 7)
    expect(r.report.retention.deleted).toEqual([older.name.split("/")[1], held.name.split("/")[1]]);
    // the run's snapshot does not hold the previous backup's head (the in-place restore went below it), and the restore it holds explains
    // that backup, judged from its verified copy, as the nightly check judges it: a warning naming the restore, that backup kept (round 5, L-1)
    expect(r.report.god_record_regressed).toEqual({ backup: below.name, head, restore: { restore_seq: 3, backup: older.name } });
    expect(exportReportAlert(r.report)).toMatchObject({ severity: "warning", summary: expect.stringContaining(`which the restore entry 3 (from the backup ${older.name}) explains`) });
    expect(store.files.has(`exports/${older.name}/manifest.json`)).toBe(false);   // gone, its copy beside the receipt kept
    expect([...store.files.keys()].some((p) => p.startsWith(`god-restores/${IDENTITY}/3-`) && p.endsWith(".manifest.json"))).toBe(true);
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
      const archive = await whole(res(exportsRoute(post("/api/v1/exports", { kind: "project-archive", scope: { projectId: state.project }, requestId: randomUUID() }))));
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
    const older = store.backup("20260101T000000000Z", at); const listless = store.backup("20260102T000000000Z", head, IDENTITY, { restores: null, copy: false });
    const r = await inTx(async () => {
      await cut(2);
      await q(`select record_god_restore($1, $2, 2, $3)`, [older.name, older.sha256, at.entry_sha256]);
      return run(store);
    });
    // its own copy is not in the store either, so the break is the bound the record gives: the entry after the record's newest
    expect(r).toMatchObject({ r: { ok: false, first_bad_seq: 4, first_bad_seq_bound: 4, reason: "backup_not_contained", break_backup: listless.name }, severity: "critical" });
  });
  // M3: manifests from before migration 0149
  it("manifests with no god_record older than the oldest with a head were made before migration 0149: skipped without a warning and counted; a headless one after a headed one still warns", async () => {
    const store = new MemoryStore(); const head = await headNow();
    store.backup("20251201T000000000Z", null); store.backup("20251202T000000000Z", null);   // no god_record at all
    const good = store.backup("20260101T000000000Z", head);
    const r = await run(store);
    expect(r).toMatchObject({ r: { ok: true, backup: good.name, pre_0149_backups: 2 }, severity: "info", details: { pre_0149_backups: 2 } });
    expect(r.r).not.toHaveProperty("warnings");
    const diag = await checkGodRecord(installerDb, { store, identity: IDENTITY });
    expect(diag).toMatchObject({ ok: true, pre_0149_backups: 2 });
    expect(diag).not.toHaveProperty("warnings");
    // a manifest that records god_record with no head is not from before 0149; one made after a headed backup is unusable
    store.backup("20251203T000000000Z", null, IDENTITY, { godRecord: true });
    const headless = store.backup("20260101T120000000Z", null);
    store.backup("20260102T000000000Z", head);
    const r2 = await run(store);
    expect(r2).toMatchObject({ r: { ok: true, pre_0149_backups: 2, warnings: [{ reason: "backup_unusable",
      backups: [{ name: headless.name, reason: "no_head" }, { name: `${IDENTITY}/20251203T000000000Z`, reason: "no_head" }] }] }, severity: "warning" });
    // an unreadable manifest is never taken for one from before 0149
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
    put("20260101T020000000Z", JSON.stringify({ export_id: "20260101T020000000Z" }));   // before migration 0149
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
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
      await confirmRestores(store, IDENTITY, false);   // the receipt written, the manifest copy not yet (reading 11: retention pins only these)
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
    expect(r.five.summary).toMatch(/retention_pinned: 5 backups are kept only because a restore entry lacking its receipt or manifest copy cites them \(more than 4\)/);
  }, 120_000);
  it("a prune run keeps a cited export while its restore entry lacks the manifest copy, and releases it once the receipt and the copy exist (review round 1 of v0.26.4, M3)", async () => {
    const store = new MemoryExportStore(); const retain = { halfHourly: 1, daily: 1 };
    const exportOn = (d: number) => runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, d)), retain });
    const r = await inTx(async () => {
      const cited = (await exportOn(1)).export_id;
      const path = `exports/${IDENTITY}/${cited}/manifest.json`;
      const h = await headNow(); const bytes = (await store.read(path))!;
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${IDENTITY}/${cited}`, sha(bytes), h.seq, h.entry_sha256]);
      await confirmRestores(store, IDENTITY, false);   // the receipt, not yet the manifest copy
      await exportOn(3); await exportOn(5);
      const kept = store.files.has(path);
      const e = (await q<{ seq: string; e: string }>(`select seq::text as seq, entry_sha256 as e from god_record where entry_kind = 'restore' order by seq desc limit 1`)).rows[0];
      await store.write(`god-restores/${IDENTITY}/${e.seq}-${e.e}.manifest.json`, bytes, "application/json", false);
      await exportOn(7);
      return { kept, released: !store.files.has(path) };
    });
    expect(r).toEqual({ kept: true, released: true });
  }, 120_000);
  it("the 30-minute export's own answer (held) is computed from the plain read: the record helper functions replaced to answer otherwise do not change it (review round 1 of v0.26.4, M3)", async () => {
    const store = new MemoryExportStore();
    const head = await headNow();
    const m = await tampered(`create or replace function verify_god_chain(p_anchor_seq bigint, p_anchor_sha256 text) returns bigint language sql as 'select 1::bigint';
      create or replace function god_record_check(p jsonb) returns jsonb language sql as $f$select '{"ok": false, "first_bad_seq": 1}'::jsonb$f$;
      create or replace function god_entry_sha256(r god_record) returns text language sql as $f$select repeat('0', 64)$f$`, async () => {
      const report = await runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 1)) });
      return JSON.parse(new TextDecoder().decode((await store.read(`exports/${IDENTITY}/${report.export_id}/manifest.json`))!));
    });
    expect(m.god_record).toMatchObject({ head, held: true });
    // the helpers made to answer clean, and an entry altered: in the snapshot only (its head's digest not the record's), the manifest
    // records held: false; in the record, the snapshot is not a verified chain and the run is critical (review round 2 of v0.26.4, L-1)
    const clean = `create or replace function verify_god_chain(p_anchor_seq bigint, p_anchor_sha256 text) returns bigint language sql as 'select null::bigint';
      create or replace function god_record_check(p jsonb) returns jsonb language sql as $f$select '{"ok": true, "first_bad_seq": null}'::jsonb$f$;
      create or replace function god_entry_sha256(r god_record) returns text language sql as $f$select r.entry_sha256$f$`;
    const base = transitionClient() as unknown as { rpc: (fn: string, args?: Record<string, unknown>) => Promise<unknown> };
    const shaped = { ...base, rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      if (fn !== "export_snapshot") return base.rpc(fn, args);
      await q("savepoint shape"); await state.db!.exec(`${OFF} update god_record set entry_sha256 = repeat('e', 64) where seq = ${head.seq}; ${ON}`);
      try { return await base.rpc(fn, args); } finally { await q("rollback to savepoint shape"); }
    } } as never;
    const notHeld = await tampered(clean, async () => {
      const report = await runExport(shaped, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 2)) });
      return { report, m: JSON.parse(new TextDecoder().decode((await store.read(`exports/${IDENTITY}/${report.export_id}/manifest.json`))!)) };
    });
    expect(notHeld.m.god_record).toMatchObject({ held: false, first_bad_seq: head.seq });
    expect(exportReportAlert(notHeld.report)).toMatchObject({ severity: "critical" });
    const notChain = await tampered(`update god_record set statement = 'altered' where seq = 2; ${clean}`, () =>
      runExport(transitionClient() as never, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 0, 3)) }));
    expect(notChain.god_record_not_chain).toEqual({ first_bad_seq: 2 });
    expect(exportReportAlert(notChain)).toMatchObject({ severity: "critical" });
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
    expect(backups.every((x) => x.copy?.size === head.seq)).toBe(true);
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
    const earlier = store.backup("20260101T000000000Z", head); const later = store.backup("20260102T000000000Z", await entryAt(3), IDENTITY, { copy: false });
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
  // does not find a record rewritten from just before the snapshot until the export holds the snapshot's head against it (when that
  // read ends), then put back (C1, D2; review round 8, L2). For that, the nightly check gives a break on every run, with the backups
  // kept, when the restore's receipt is older than the backup (v0.26.4)
  // For a forged restore over a truncated record that has its receipt (C1b), the signal is restore_below_backup on every run, with the
  // backups kept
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
        await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
      await expect(call({ source: "none", backup_break: bb }), JSON.stringify(bb)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: a backup break is backup_not_contained, backup_not_held, or backup_regressed naming the earlier backup/);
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
  /** copyChainBreak over a copy's rows given as objects of every column's text form, ending at its last row. */
  const copyBreak = (rows: Array<Record<string, string | null>>) => {
    const parsed = copyRows(GOD_RECORD_COLUMNS, rows.map((r) => GOD_RECORD_COLUMNS.map((c) => r[c] ?? null)));
    const last = parsed?.[parsed.length - 1];
    return copyChainBreak(parsed, last ? { seq: last.seq, entry_sha256: last.entry_sha256 } : { seq: 0, entry_sha256: ZERO_SHA256 });
  };
  const textRows = (g: GodRows) => copyRows(g.columns, g.rows)!.map((x) => x.text!);

  // H1: the reviewer's N1, N1b and N4
  it("N1: an old in-place restore held by both copies does not excuse a later shaped snapshot: the export and the nightly check are critical", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const e0 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${e0.export_id}`, e0.manifest_sha256, h.seq, h.entry_sha256]);
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
    const c: ConfirmedRestore = { restore_seq: 4, entry_sha256: R.entry_sha256, backup: `${ID}/20260101T000000000Z`, head: { seq: 3, entry_sha256: d(3) },
      source_identity: ID, restores: [], receipt_at: Date.UTC(2099, 0, 1), first_at: Date.UTC(2099, 0, 1) };
    const map = (n: number, at: Record<number, string> = {}) => new Map(Array.from({ length: n }, (_, i) => [i + 1, at[i + 1] ?? d(i + 1)] as [number, string]));
    const rest = { records: null, has_god_record: true, chain_break: null };
    // the earlier backup: entries 1..5, not holding R; the later: 1..3, R, 5' (the restore went below the earlier one)
    const earlier: StoredBackup = { ...rest, name: `${ID}/20260102T000000000Z`, id: "20260102T000000000Z", head: { seq: 5, entry_sha256: d(5) }, restores: [], copy: map(5), chain: true, held: true as boolean | null };
    const later = (o: { chain?: boolean; at?: Record<number, string> } = {}): StoredBackup => ({ ...rest, name: `${ID}/20260103T000000000Z`, id: "20260103T000000000Z",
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

  // the reviewer's N2 is the fourth P2 variant above; here the verification in application code (revision v0.26.4 reading 9)
  it("copyChainBreak: null for the record's own rows (each digest computed from its text forms); the first entry whose digest, link or contiguity fails, or whose text forms do not read", async () => {
    const all = textRows(HONEST_ROWS);
    expect(copyBreak(all)).toBeNull();
    expect(copyBreak(all.slice(0, 3))).toBeNull();
    expect(copyBreak([])).toBeNull();
    expect(copyBreak(all.map((x) => (x.seq === "3" ? { ...x, statement: "altered" } : x)))).toBe(3);   // a column the digest covers
    expect(copyBreak(all.map((x) => (x.seq === "2" ? { ...x, occurred_at: "2020-01-01 00:00:00+00" } : x)))).toBe(2);
    // a time that is not ISO does not read
    expect(copyBreak(all.map((x) => (x.seq === "2" ? { ...x, occurred_at: "yesterday" } : x)))).toBe(2);
    // the digest rewritten and the next entry's link fixed up: the digest computed from the row finds it
    expect(copyBreak(all.map((x) => (x.seq === "3" ? { ...x, entry_sha256: "9".repeat(64) } : x.seq === "4" ? { ...x, prev_sha256: "9".repeat(64) } : x)))).toBe(3);
    expect(copyBreak(all.map((x) => (x.seq === "4" ? { ...x, prev_sha256: "8".repeat(64) } : x)))).toBe(4);   // a link
    expect(copyBreak(all.filter((x) => x.seq !== "3"))).toBe(3);   // a gap
    expect(copyBreak([all[0], all[1], all[1], all[2]])).toBe(3);   // a seq twice
    expect(copyBreak(all.map((x) => (x.seq === "2" ? { ...x, content_gone: "maybe" } : x)))).toBe(2);   // a text form that does not read
    const rows = copyRows(HONEST_ROWS.columns, HONEST_ROWS.rows)!;
    const head = { seq: rows.length, entry_sha256: rows[rows.length - 1].entry_sha256 };
    expect(copyChainBreak(rows.slice(0, -1), head)).toBe(head.seq);   // ends below the head
    expect(copyChainBreak(rows, { ...head, entry_sha256: "7".repeat(64) })).toBe(head.seq);   // the last row is not the head
    expect(copyChainBreak(rows.map((x) => ({ ...x, text: null })), head)).toBe(1);   // a column missing from the copy
    expect(copyChainBreak(rows.map((x) => ({ ...x, prev_sha256: null })), head)).toBe(1);   // no prev_sha256 column
    expect(copyChainBreak([], { seq: 0, entry_sha256: ZERO_SHA256 })).toBeNull();   // the empty record
    expect(Object.keys(rows[0].text!).sort()).toEqual([...GOD_RECORD_COLUMNS].sort());
  });
  // AC-107 (T-GOD02-13): a backup from before migration 0246 has no column subject_project
  it("a copy without the column subject_project is a verified chain; without the column, a copy that held a value is not, and no other column can be missing", async () => {
    const without = (g: GodRows, c: string): GodRows => { const at = g.columns.indexOf(c); return { ...g, columns: g.columns.filter((x) => x !== c), rows: g.rows.map((r) => r.filter((_, i) => i !== at)) }; };
    const breaks = (g: GodRows) => { const rows = copyRows(g.columns, g.rows)!; const last = rows[rows.length - 1]; return copyChainBreak(rows, { seq: last.seq, entry_sha256: last.entry_sha256 }); };
    // a record of its own, rolled back: the database can hold entries of other test files, and some of those have a project
    const fresh = async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 0; ${ON}`);
      for (const x of ["first", "second"]) await q(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person', 'subject_kind', 'users', 'subject_id', $1::text, 'statement', $2::text))`, [U.stephen, x]);
      return godRows();
    };
    const plain = await inTx(fresh);
    expect(plain.rows.map((r) => r[plain.columns.indexOf("subject_project")])).toEqual([null, null]);
    expect(breaks(plain)).toBeNull(); expect(breaks(without(plain, "subject_project"))).toBeNull();
    expect(breaks(without(plain, "granter_id"))).toBe(1);
    const out = await inTx(async () => {
      await fresh();
      await q(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person', 'subject_kind', 'projects', 'subject_id', $2::text))`,
        [U.stephen, (await q<{ id: string }>(`insert into projects (name, created_by) values ('copy', $1) returning id`, [U.stephen])).rows[0].id]);
      return { g: await godRows(), rows: await readRecordRows(installerDb), head: await headNow() };
    });
    expect(verifyChain(out.rows, null)).toBeNull(); expect(out.rows[out.rows.length - 1].text.subject_project).not.toBeNull();
    expect(breaks(out.g)).toBeNull(); expect(breaks(without(out.g, "subject_project"))).toBe(out.head.seq);
    const at = out.g.columns.indexOf("subject_project");
    expect(breaks({ ...out.g, rows: out.g.rows.map((r) => (r[0] === "1" ? r.map((v, i) => (i === at ? randomUUID() : v)) : r)) })).toBe(1);   // a value that somebody added
  });
  it("the column carried is read as jsonb's own text form, as jsonb_build_object nests it (not as a JSON string, as jsonb_populate_record would)", async () => {
    const out = await inTx(async () => {
      await state.db!.exec(`${OFF} delete from god_record where seq > 0; ${ON}`);
      await q(`select append_god_entry('carried', jsonb_build_object('carried', jsonb_build_object('table', 'overrides', 'row', jsonb_build_object('a', 1))))`);
      const rows = textRows(await godRows());
      const populated = (await q<{ d: string }>(`select god_entry_sha256(jsonb_populate_record(null::god_record, $1::jsonb)) as d`, [JSON.stringify(rows[0])])).rows[0].d;
      return { rows, verdict: copyBreak(rows), populated };
    });
    expect(out.rows[0].carried).toMatch(/^\{/);
    expect(out.verdict).toBeNull();
    expect(out.populated).not.toBe(out.rows[0].entry_sha256);
  });
  it("listBackups: each copy verified once per file digest, columns and head, then kept only as a map", async () => {
    const store = new MemoryStore(); const head = await headNow();
    store.backup("20260101T000000000Z", head, ID, { copy: true, held: true }); store.backup("20260102T000000000Z", head, ID, { copy: true, held: true });
    store.backup("20260103T000000000Z", await entryAt(3), ID, { records: [{ seq: 1, entry_sha256: "a".repeat(64) }] });
    const listed = await listBackups(store, ID);
    expect(listed.map((b) => [b.chain, b.copy instanceof Map, b.chain_break])).toEqual([[true, true, null], [true, true, null], [false, true, 1]]);
    expect(listed[0].copy).toBe(listed[1].copy);   // one verification, shared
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
    // each number literal is written as the double it is held as (beyond 2^53, so no lint loss of precision): the same values as
    // before, 1234567890123456800 (19 digits, over 18) and 123456789012345680 (18 digits)
    for (const seq of ["3", 1e19, 1234567890123456800])
      await expect(call({ source: "none", restore_break: { seq, reason: "restore_unconfirmed" } }), String(seq)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: a restore break names/);
    for (const seq of ["3", 1e19, 1234567890123456800])
      await expect(call({ source: "none", backup_break: { seq, backup: later } }), String(seq)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: a backup break names the first entry that differs/);
    expect((await call({ source: "none", restore_break: { seq: 123456789012345680, reason: "restore_unconfirmed" } })).rows[0]).toMatchObject({ r: { ok: false } });
    for (const e of [later, `${ID}/20260103T000000000Z`])
      await expect(call({ source: "none", backup_break: { seq: 2, backup: later, earlier_backup: e, reason: "backup_regressed" } }), e).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: a backup break is backup_not_contained, backup_not_held, or backup_regressed/);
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
  const append = async (n: number) => { for (let i = 0; i < n; i++) await q(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.stephen]); };
  type Rpc = (fn: string, args?: Record<string, unknown>) => Promise<unknown>;
  /** A client whose `fn` answers as `answer` says, the rest as the database does. */
  const wrapping = (answer: (fn: string, args: Record<string, unknown>, base: Rpc) => Promise<unknown> | undefined) => {
    const base = transitionClient() as unknown as { rpc: Rpc; from: (t: string) => Record<string, unknown> };
    return { ...base, rpc: async (fn: string, args: Record<string, unknown> = {}) => (await answer(fn, args, base.rpc.bind(base))) ?? base.rpc(fn, args),
      // the plain read of the record (readGodRecordRows) is answered as the function "god_record_read"
      from: (t: string) => {
        const b = base.from(t) as Record<string, unknown> & { then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise<unknown> };
        if (t !== "god_record") return b;
        const orig = b.then.bind(b);
        const read: Rpc = async () => new Promise((ok, bad) => { void orig(ok, bad); });
        b.then = (ok, bad) => Promise.resolve(answer("god_record_read", {}, read)).then((x) => x ?? read("god_record_read", {})).then(ok, bad);
        return b;
      } } as never;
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
  it("listBackups keys a copy on its file digest, its columns and its head", async () => {
    const store = new MemoryStore(); const head = await headNow();
    const swapped = HONEST_ROWS.columns.map((c) => (c === "entry_kind" ? "operation" : c === "operation" ? "entry_kind" : c));
    store.backup("20260101T000000000Z", head, ID, { copy: true, held: true });
    store.backup("20260102T000000000Z", head, ID, { rows: { columns: swapped, rows: HONEST_ROWS.rows.slice(0, head.seq) } });
    store.backup("20260103T000000000Z", head, ID, { rows: { columns: swapped, rows: HONEST_ROWS.rows.slice(0, head.seq) } });
    const files = [...store.files].filter(([p]) => p.endsWith("god_record.ndjson")).map(([, b]) => sha(b));
    expect(new Set(files).size).toBe(1);   // one file's bytes under two column orders
    const listed = await listBackups(store, ID);
    expect(listed.map((b) => b.chain)).toEqual([true, false, false]);   // verified apart: the swapped order is no chain
    expect(listed[1].copy).toBe(listed[2].copy);   // the swapped order once, shared by the second and third
    expect(listed[0].copy).not.toBe(listed[1].copy);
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
    // a copy that cannot be read at all (missing, or another digest) is not a verified chain either: the same warning, saying so
    // (REQ-GOD-07, ADR-016 (c); review round 2 of v0.26.4, M-1)
    for (const how of ["missing", "another digest"]) {
      const s = new MemoryStore(); s.backup("20260101T000000000Z", await headNow(), ID, { records: [{ seq: 1, entry_sha256: "a".repeat(64) }] });
      const file = `exports/${ID}/20260101T000000000Z/tables/god_record.ndjson`;
      if (how === "missing") s.files.delete(file); else s.files.set(file, new TextEncoder().encode("altered\n"));
      const r = await run(s);
      expect(r.r, how).toMatchObject({ warnings: [{ reason: "backup_not_chain", backups: [{ name: `${ID}/20260101T000000000Z`, first_bad_seq: null, unreadable: true }] }] });
      expect(r.severity, how).not.toBe("info");
      expect(r.summary, how).toContain(`${ID}/20260101T000000000Z (cannot be read: missing, or not the digest its manifest records)`);
    }
  });
  it("warningText words a backup_not_chain with no entry", () => {
    expect(warningText({ source: "backup", reason: "backup_not_chain", backups: [{ name: `${ID}/20260101T000000000Z`, first_bad_seq: null }, { name: `${ID}/20260102T000000000Z`, first_bad_seq: 3 },
      { name: `${ID}/20260103T000000000Z`, first_bad_seq: null, unreadable: true }] }, null))
      .toBe(`backup_not_chain: backups whose own copy of the record is not a whole verified chain: ${ID}/20260101T000000000Z (does not read as the record's columns), ${ID}/20260102T000000000Z (from entry 3), ${ID}/20260103T000000000Z (cannot be read: missing, or not the digest its manifest records). Check how each was made`);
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
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
    // first at the restore entry (firstDifference over the snapshot's own entries, in application code; review round 7, L2)
    expect(out.shaped).not.toHaveProperty("god_record_not_chain");
    expect(out.shaped.god_record_not_held).toEqual({ head: { seq: out.real.seq, entry_sha256: expect.not.stringMatching(out.real.entry_sha256) }, first_bad_seq: out.R });
    expect(exportReportAlert(out.shaped)).toMatchObject({ severity: "critical",
      summary: expect.stringContaining(`but the GOD record does not hold its own snapshot's newest entry ${out.real.seq}: the snapshot and the record differ at entry ${out.R} `
        + `(the snapshot was shaped, or entries were removed from the record after it)`) });
    // its manifest records it (review round 7, L1), so the confirmed restore never explains that backup: a break on every run
    expect(manifestOf(store, out.shaped.export_id).god_record).toMatchObject({ head: out.shaped.god_record_not_held!.head, held: false, first_bad_seq: out.R });
    for (const r of [out.clean, out.tampered, out.later])
      expect(r).toMatchObject({ r: { ok: false, reason: "backup_not_held", first_bad_seq: out.R, break_backup: `${ID}/${out.shaped.export_id}` }, severity: "critical" });
    expect(out.e3.god_record_regressed).toEqual({ backup: `${ID}/${out.shaped.export_id}`, head: expect.any(Object) });
    expect(exportReportAlert(out.e3)).toMatchObject({ severity: "critical" });
    expect(out.kept).toEqual(expect.arrayContaining([out.shaped.export_id]));   // (the cited export goes once its receipt and manifest copy exist, reading 7)
  });
  // review round 7, L2: the reviewer's W1
  it("W1: the not_held alert names the first entry at which the record differs from the snapshot, not its head", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
      const R = h.seq + 1;
      await append(3);
      return { R, shaped: await exp(shaping(recompute(R)), store, 2) };
    });
    expect(out.shaped.god_record_not_held!.first_bad_seq).toBe(out.R);
    expect(out.shaped.god_record_not_held!.head.seq).toBeGreaterThan(out.R);
    expect(exportReportAlert(out.shaped)!.summary).toMatch(new RegExp(`the snapshot and the record differ at entry ${out.R} \\(the snapshot was shaped, or entries were removed from the record after it\\)`));
    // the first difference is named from the snapshot's own entries, in application code: never only a bound
    expect(out.shaped.god_record_not_held).not.toHaveProperty("bound");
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
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
  it("C1: a record rewritten from just before the snapshot until the export holds the snapshot's head against it (when that read ends), then put back, is not found by the closing rule, but the restore made before it never explains it (its receipt is older than the backup; v0.26.4): a break on every run, and the backups are kept", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
    // the restore's receipt was uploaded before this backup was made, so the restore never explains it (revision v0.26.4 readings 1
    // and 10: a backup's export id against the receipt's first upload): what was an accepted residual is a break on every run
    for (const r of [out.clean, out.tampered, out.later])
      expect(r).toMatchObject({ r: { ok: false, reason: "backup_not_contained", break_backup: `${ID}/${out.shaped.export_id}` }, severity: "critical" });
    expect(exportReportAlert(out.e3)).toMatchObject({ severity: "critical" });
    expect(out.kept).toEqual(expect.arrayContaining([out.shaped.export_id]));   // (the cited export goes once its receipt and manifest copy exist, reading 7)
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
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
      const e3 = await exp(transitionClient(), store, 3);
      const after = await run(store);
      await exp(transitionClient(), store, 4, small);
      return { h, r1, e2, base, e3, after, later: await run(store, small), kept: kept(store) };
    });
    expect(out.base).toMatchObject({ r: { ok: true }, severity: "info" });
    expect(exportReportAlert(out.e3)).toMatchObject({ severity: "warning" });
    const explained = { reason: "restore_below_backup", restores: [{ restore_seq: out.h.seq + 1, backup: `${ID}/${out.r1.export_id}`, differences: [{ backup: `${ID}/${out.e2.export_id}` }] }] };
    for (const r of [out.after, out.later]) expect(r).toMatchObject({ r: { ok: true, warnings: [explained] }, severity: "warning" });
    expect(out.kept).toEqual(expect.arrayContaining([out.e2.export_id]));   // (the cited export goes once its receipt and manifest copy exist, reading 7)
  });
  // review round 8: the reviewer's D1, D2, D4 and D5
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /** export_snapshot sees `hide` (rolled back right after it), and the first plain read of the record fails as `mode` says: an
   *  error, or an answer later than the run's call timeout (1000 ms, set by the test). */
  const forced = (hide: string, mode: "error" | "timeout") => {
    let first = true;
    return wrapping(async (fn, args, rpc) => {
      if (fn === "export_snapshot") {
        await q("savepoint shape"); await state.db!.exec(`${OFF} ${hide} ${ON}`);
        try { return await rpc(fn, args); } finally { await q("rollback to savepoint shape"); }
      }
      if (fn !== "god_record_read" || !first) return undefined;
      first = false;
      if (mode === "error") return { data: null, error: { message: "canceling statement due to lock timeout", code: "55P03" } };
      await sleep(1500); return rpc(fn, args);
    });
  };
  /** The record itself rewritten by `hide` from just before export_snapshot until the first plain read of the record ends (the
   *  export holding the snapshot's head against the record), then put back. The read takes a page at a time (READ_PAGE entries) and
   *  ends at an empty page or at an error, so every page shows the rewritten record. */
  const narrow = (hide: string) => {
    let open = false;
    return wrapping(async (fn, args, rpc) => {
      if (fn === "export_snapshot") { await q("savepoint narrow"); await state.db!.exec(`${OFF} ${hide} ${ON}`); open = true; return rpc(fn, args); }
      if (fn !== "god_record_read" || !open) return undefined;
      let more = false;
      try { const page = await rpc(fn, args) as { data?: unknown[] | null }; more = !!page.data?.length; return page; }
      finally { if (!more) { open = false; await q("rollback to savepoint narrow"); } }
    });
  };
  for (const mode of ["error", "timeout"] as const)
    it(`D1 (${mode}): when holding the snapshot's head against the record fails, the manifest records no held, the alert says no restore will ever explain this backup, and none does: critical on every run, the backup kept`, async () => {
      const store = new MemoryExportStore();
      const out = await inTx(async () => {
        const r1 = await exp(transitionClient(), store, 1);
        const h = await headNow();
        await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
        await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
      expect(out.kept).toEqual(expect.arrayContaining([out.shaped.export_id]));   // (the cited export goes once its receipt and manifest copy exist, reading 7)
    });
  it("D2 (the residual closed by the receipt, v0.26.4): a record rewritten from just before the snapshot until the export holds the snapshot's head against it (when that read ends), then put back, is not found by the closing rule: the manifest records held: true, yet the restore, whose receipt is older than that backup, never explains it: a break on every run, the backups kept", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
    // the restore's receipt was uploaded before this backup was made, so the restore never explains it (revision v0.26.4 readings 1
    // and 10: a backup's export id against the receipt's first upload): what was an accepted residual is a break on every run
    for (const r of [out.clean, out.tampered, out.later])
      expect(r).toMatchObject({ r: { ok: false, reason: "backup_not_contained", break_backup: `${ID}/${out.shaped.export_id}` }, severity: "critical" });
    expect(exportReportAlert(out.e3)).toMatchObject({ severity: "critical" });
    expect(out.kept).toEqual(expect.arrayContaining([out.shaped.export_id]));   // (the cited export goes once its receipt and manifest copy exist, reading 7)
  });
  it("D2 on a record of more than one page: every page of the read shows the rewritten record, so the manifest records held: true", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const R = (await headNow()).seq + 1, n = Math.max(3, READ_PAGE + 1 - (R - 1));
      // the entry at R names another holder than recompute() writes, so the digest of every entry from R on differs
      await q(`select append_god_entry('grant', jsonb_build_object('holder_id', case i when 1 then $1::text else $2::text end, 'holder_kind', 'person')) from generate_series(1, $3::int) i`, [U.demo, U.stephen, n]);
      const before = await headNow();
      const shaped = await exp(narrow(recompute(R)), store, 2);
      return { before, shaped, god: manifestOf(store, shaped.export_id).god_record, after: await headNow() };
    });
    expect(out.before.seq).toBeGreaterThan(READ_PAGE);
    expect(out.god).toMatchObject({ held: true, head: { seq: out.before.seq } });
    expect(out.god.head.entry_sha256).not.toBe(out.before.entry_sha256);   // the snapshot is the rewritten record
    expect(exportReportAlert(out.shaped)).toBeNull();
    expect(out.after).toEqual(out.before);   // the record is back
  });
  it("D4: a backup whose manifest records held: false stays a break after the owner commits a rewrite of the record that matches it, at the entry its manifest records, and the retention keeps it", async () => {
    const store = new MemoryExportStore();
    const out = await inTx(async () => {
      const r1 = await exp(transitionClient(), store, 1, small);
      const h = await headNow();
      await q(`select record_god_restore($1, $2, $3, $4)`, [`${ID}/${r1.export_id}`, r1.manifest_sha256, h.seq, h.entry_sha256]);
      await confirmRestores(store);   // the restore's confirm step (v0.26.4 reading 2)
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
    const broken = { r: { ok: false, reason: "backup_not_held", first_bad_seq: out.R, break_backup: `${ID}/${out.shaped.export_id}` }, severity: "critical" };
    expect(out.before).toMatchObject(broken);
    // the record now holds that backup's head, yet its manifest says the record did not when it was made (review round 8, L3)
    // (the rewrite also removed the restore entry its receipt names: that receipt is a break at the same entry, reported first)
    for (const r of [out.rewritten, out.after]) {
      expect(r).toMatchObject({ r: { ok: false, first_bad_seq: out.R, reason: "restore_receipt_not_contained" }, severity: "critical" });
      expect(r.r).not.toHaveProperty("first_bad_seq_bound");
    }
    // the retention keeps it, though the record holds its head and the small retention would remove it
    expect(out.kept).toContain(out.shaped.export_id);
    expect(out.kept).toContain(out.reports[2].export_id);
  });
  it("D5 (god06-r9-lows L2, L3): a manifest's held: false break is exact only when it records no first_bad_seq_bound at all, and only from 1 to its head; anything else is a bound at its head", async () => {
    const head = { seq: 5, entry_sha256: "a".repeat(64) };
    const m = (g: Record<string, unknown>) => ({ god_record: { head, held: false, ...g } });
    expect(manifestHeldBreak(m({ first_bad_seq: 3 }))).toEqual({ seq: 3 });
    expect(manifestHeldBreak(m({ first_bad_seq: 5 }))).toEqual({ seq: 5 });
    for (const bound of [true, "true", false, null, 1])   // the flag present in any form is a bound, never taken as exact
      expect(manifestHeldBreak(m({ first_bad_seq: 3, first_bad_seq_bound: bound })), JSON.stringify(bound)).toEqual({ seq: 3, bound: true });
    for (const s of [0, -1, 6, 2.5, "3", null, undefined])   // outside 1..head, or no whole number: a bound at the head
      expect(manifestHeldBreak(m({ first_bad_seq: s })), JSON.stringify(s)).toEqual({ seq: 5, bound: true });
    expect(manifestHeldBreak({ god_record: { head, held: true, first_bad_seq: 3 } })).toBeNull();
    expect(manifestHeldBreak({ god_record: { head: null, held: false } })).toBeNull();
    // the nightly check names such a manifest's break as a bound
    const store = new MemoryStore(); const now = await headNow();
    store.backup("20260101T000000000Z", now, ID, { copy: true, held: false });
    const r = await run(store);
    expect(r).toMatchObject({ r: { ok: false, reason: "backup_not_held", first_bad_seq: now.seq, first_bad_seq_bound: now.seq }, severity: "critical",
      summary: expect.stringContaining(`broken at or before entry ${now.seq}`) });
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
  for (const fn of ["god_record_read"])
    it(`a failure of the plain read of the record (${fn}) after the export's own snapshot is critical as such, never a retention error`, async () => {
      const store = new MemoryExportStore();
      const r = await inTx(async () => {
        await exp(transitionClient(), store, 1);
        // only the first read fails: the one on the run's own snapshot (the retention's own read of the record answers)
        let first = true;
        return exp(wrapping(async (f) => (f === fn && first ? ((first = false), { data: null, error: { message: "the database answered 500", code: "XX000" } }) : undefined)), store, 2);
      });
      expect(r.god_record_unverified).toMatch(/500/);
      expect(r.retention).not.toHaveProperty("error");
      expect(exportReportAlert(r)).toMatchObject({ severity: "critical", summary: expect.stringContaining("the GOD record's own snapshot could not be verified") });
      expect(exportReportAlert(r)!.details).not.toHaveProperty("retention_error");
    });

  // F5: memory at scale
  it("listBackups verifies each copy once per file digest, columns and head, at most READ_CONCURRENCY manifests read at a time, and keeps only maps", async () => {
    const store = new MemoryStore();
    const ids = Array.from({ length: 20 }, (_, i) => `202601${String(i + 1).padStart(2, "0")}T000000000Z`);
    ids.forEach((id, i) => { const ch = chainOf(1 + (i % 3)); store.backup(id, { seq: ch.digests.length, entry_sha256: ch.digests[ch.digests.length - 1] }, ID, { rows: ch }); });
    const listed = await listBackups(store, ID);
    expect(listed.every((b) => b.copy instanceof Map && b.chain === true && b.chain_break === null)).toBe(true);
    expect(new Set(listed.map((b) => b.copy)).size).toBe(3);   // three distinct copies, each verified once and shared
    // a store whose god_record file is not the one its manifest records is never judged from another backup's bytes
    store.files.set(`exports/${ID}/${ids[19]}/tables/god_record.ndjson`, new TextEncoder().encode("x"));
    expect((await listBackups(store, ID))[19]).toMatchObject({ copy: null, chain: false, chain_break: null });
  });
});

describe("this installation's identity, from the project reference alone (review round 1 of v0.26.4, M2)", () => {
  it("a URL that names no project reference: the nightly job reads no store rule and raises the critical alert, saying the identity cannot be derived; the GOD record export records it too", async () => {
    const url = "https://sdd.example.org"; const urlBefore = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const store = new MemoryStore(); store.backup("20260101T000000000Z", await headNow(), headIdentity(url));
    expect(installationIdentity(url)).toBeNull();
    process.env.CRON_SECRET = SECRET; process.env.NEXT_PUBLIC_SUPABASE_URL = url; blob.store = store;
    const logged = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    as(null);
    try {
      const r = await res(godCheck(get(SECRET)));
      expect(r).toMatchObject({ status: 500, body: { ok: true, store_unreadable: NO_IDENTITY, anchor: null, alerted: true } });
      expect([...logged.mock.calls, ...errors.mock.calls].flat().map(String).join("\n")).toMatch(/cannot read the backup store as this installation's \(this installation's identity cannot be derived/);
      as(U.stephen); resetNewestBackupCache();
      expect((await res(godExportRoute(get()))).body.manifest.god_record).toMatchObject({ store_unreadable: NO_IDENTITY, anchor: null });
    } finally {
      as(U.stephen); blob.store = null; resetNewestBackupCache();
      if (urlBefore === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = urlBefore;
    }
  });
  it("the alert names the identity that cannot be derived", () => {
    const a = godCheckAlert({ ok: true, first_bad_seq: null, reason: null, head: { seq: 3, entry_sha256: "a".repeat(64) }, anchor: null, anchor_source: "none", backup: null, store_unreadable: NO_IDENTITY } as never, "2026-01-01T00:00:00.000Z", true);
    expect(a).toMatchObject({ severity: "critical", summary: expect.stringMatching(/^the GOD record check cannot read the backup store as this installation's .*so no backup, restore or receipt rule was checked/) });
  });
});

describe("review round 1 of v0.26.4: the plain read, the cited backup's source, the retention's other pins (L3, L5, L8)", () => {
  it("the plain read pages by seq until an empty page, so a server capping a page below READ_PAGE still yields every entry; a page not rising is a read that did not hold (L5)", async () => {
    const all = await readRecordRows(installerDb);
    expect(all.length).toBeGreaterThan(2);
    expect(READ_PAGE).toBeGreaterThan(2);
    const capped = await readGodRecordRows({ from: plainRead(state.db!, { cap: 2 }) } as never);
    expect(capped.map((r) => [r.seq, r.entry_sha256])).toEqual(all.map((r) => [r.seq, r.entry_sha256]));
    // a server that answers the same page whatever was asked: refused, never a record cut short or repeated
    const page = (await q<Record<string, unknown>>(GOD_RECORD_SQL)).rows.slice(0, 2);
    const same = { select: () => same, order: () => same, gt: () => same, limit: async () => ({ data: page, error: null }) };
    await expect(readGodRecordRows({ from: () => same } as never)).rejects.toThrow(/did not hold.*could not run/);
  });
  it("a cited backup whose source cannot be read is taken as this installation's own, the stricter reading: only own backups made after it are explained (L3)", () => {
    const c = { restore_seq: 5, entry_sha256: "c".repeat(64), backup: `${IDENTITY}/20260201T000000000Z`, head: { seq: 4, entry_sha256: "4".repeat(64) },
      source_identity: null, restores: [], receipt_at: Date.parse("2026-03-01T00:00:00Z"), first_at: Date.parse("2026-03-01T00:00:00Z") };
    const b = { name: `${IDENTITY}/20260115T000000000Z`, id: "20260115T000000000Z", held: true, head: { seq: 6, entry_sha256: "6".repeat(64) }, restores: [],
      chain: true, copy: new Map([[5, "e".repeat(64)]]) };
    expect(restoreExplains(c as never, IDENTITY, b as never)).toBe(false);
    expect(restoreExplains({ ...c, source_identity: "fedcba9876543210" } as never, IDENTITY, b as never)).toBe(true);
    expect(restoreExplains({ ...c, source_identity: IDENTITY } as never, IDENTITY, b as never)).toBe(false);
    expect(restoreExplains(c as never, IDENTITY, { ...b, id: "20260215T000000000Z" } as never)).toBe(true);
  });
  it("the retention's other pins: held false, a head the record does not hold, a head the newest copy does not hold, an unreadable manifest; never a backup the record and the newest copy hold (L8)", () => {
    const d = (n: number) => String(n).repeat(64);
    const record = new Map([[1, d(1)], [2, d(2)], [3, d(3)]]);
    const backups = [
      { id: "20260101T000000000Z", head: { seq: 1, entry_sha256: d(1) }, held: false },
      { id: "20260102T000000000Z", head: { seq: 9, entry_sha256: d(9) } },
      { id: "20260103T000000000Z", head: null, unusable: "unreadable" },
      { id: "20260104T000000000Z", head: { seq: 2, entry_sha256: d(2) }, held: true },
      { id: "20260105T000000000Z", head: { seq: 3, entry_sha256: d(3) }, held: true, copy: new Map([[1, d(1)], [2, d(2)], [3, d(3)]]) },
    ];
    expect([...pinnedOtherwise(backups as never, record)].sort()).toEqual(["20260101T000000000Z", "20260102T000000000Z", "20260103T000000000Z"]);
    // a newest copy that holds another entry 2: the backup at entry 2 is kept for that reason too
    const other = [...backups.slice(0, 4), { ...backups[4], copy: new Map([[1, d(1)], [2, d(7)], [3, d(3)]]) }];
    expect(pinnedOtherwise(other as never, record).has("20260104T000000000Z")).toBe(true);
  });
});
