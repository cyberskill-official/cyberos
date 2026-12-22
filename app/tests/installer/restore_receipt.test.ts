// The restore's receipt (T-GOD02-06; revision v0.26.4 readings 1, 2, 7 and 8), on PGlite with an in-memory store: every restore
// writes the pending receipt file right after the load commits and prints it, then runs the one confirm step (the receipt last, a copy
// of the cited manifest, identical files skipped, differing ones refused, the pending file removed once every write succeeded); without
// the store's token the entry is restore_unconfirmed until `--receipt` confirms it; a pending file of another installation confirms
// only against a descendant target; `--carry-from` copies a source's receipts after a restore by other means, with its three refusals
// and its marker; a target whose identity cannot be derived is refused before loading.
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openLocal, seed, openRestoreTarget } from "../db";
import { takeBackup } from "../../installer/backup.mjs";
import { carryFrom, confirmPending, dirSource, main, restoreExport, RestoreRefused } from "../../installer/restore-export.mjs";
import { checkGodRecord, copyPath, installationIdentity, markerBytes, markerPath, pendingBytes, pendingName, projectRef, receiptBytes, receiptPath,
  targetIdentity } from "../../installer/god-anchor.mjs";
import { MemoryStore } from "../mirror-fakes";
import { tmp, FIXTURE_DOMAIN } from "./_world";

const SRC = "1111111111111111"; const A = "aaaaaaaaaaaaaaaa"; const B = "bbbbbbbbbbbbbbbb";
const pendingDir = () => mkdtempSync(join(tmpdir(), "god-pending-"));
const text = (b: Uint8Array | null) => (b ? new TextDecoder().decode(b) : null);
const quiet = () => { const lines: string[] = []; return { lines, log: (s: string) => { lines.push(s); } }; };

/** A seeded database's backup (its manifest recording `source`) restored into a new database as `identity`, with `store` or none. */
async function restored(identity: string, store: MemoryStore | null, source = SRC) {
  const db = await openLocal(); await seed(db);
  const dir = join(tmp(), `backup-${identity}-${Math.random().toString(16).slice(2)}`);
  const b = await takeBackup(db, { dir, migration: "x", sourceIdentity: source });
  const target = await openRestoreTarget(); const into = pendingDir(); const { lines, log } = quiet();
  const r = await restoreExport({ source: dirSource(dir), db: target, log, manifestSha256: b.manifestSha256, identity, store, pendingDir: into });
  return { db, dir, b, target, into, r, lines, manifestBytes: new Uint8Array(readFileSync(join(dir, "manifest.json"))) };
}

describe("the restore's receipt (reading 2)", () => {
  it("with the store's token: the pending file printed and written, then the copy and the receipt (last) under the target, the pending file removed; the check is clean", async () => {
    const store = new MemoryStore();
    const { r, target, lines, manifestBytes, dir } = await restored(A, store);
    expect(r.restoreEntry).toBeGreaterThan(0);
    expect(r.confirmed).toBe(true);
    const entry = (await target.query<{ e: string }>(`select entry_sha256 as e from god_record where seq = $1`, [r.restoreEntry])).rows[0].e;
    const fields = { seq: r.restoreEntry!, entry_sha256: entry, backup: expect.stringMatching(/^installer-backup\//), manifest_sha256: r.manifestSha256, source_identity: SRC, identity: A };
    // printed before it is written, so a lost file can be saved again from the log
    const printed = lines.find((l) => l.includes("cyberos/god-restore-pending/v1"))!;
    expect(JSON.parse(printed.slice(printed.indexOf("{")))).toEqual({ format: "cyberos/god-restore-pending/v1", ...fields });
    expect(r.pending).toBe(join(dirname(dir), pendingName(r.restoreEntry!, entry)));   // beside the local backup directory
    expect(existsSync(r.pending!)).toBe(false);   // removed once every write succeeded
    // the copy of the cited manifest and the receipt, its bytes fixed by the pending file's fields alone; the receipt written last
    expect(text(await store.read(copyPath(A, r.restoreEntry!, entry)))).toBe(text(manifestBytes));
    const receipt = await store.read(receiptPath(A, r.restoreEntry!, entry));
    expect(JSON.parse(text(receipt)!)).toEqual({ format: "cyberos/god-restore-receipt/v1", ...fields });
    expect(store.writes.map((w) => w.path).slice(-1)).toEqual([receiptPath(A, r.restoreEntry!, entry)]);
    expect(store.writes.every((w) => w.overwrite === false)).toBe(true);
    expect(await checkGodRecord(target, { store, identity: A })).toMatchObject({ ok: true, anchor_source: "restore", first_bad_seq: null });
  });
  it("without the token: restore_unconfirmed until --receipt confirms it from the pending file; a second run skips identical files", async () => {
    const store = new MemoryStore();
    const { r, target, dir, into } = await restored(A, null);
    expect(r).toMatchObject({ confirmed: false });
    expect(existsSync(r.pending!)).toBe(true);
    const kept = readFileSync(r.pending!);
    expect(await checkGodRecord(target, { store, identity: A })).toMatchObject({ ok: false, first_bad_seq: r.restoreEntry, reason: "restore_unconfirmed" });
    expect(await checkGodRecord(target, { store: null, identity: null })).toMatchObject({ store_unreadable: expect.any(String) });
    const c = await confirmPending({ store, db: target, identity: A, pendingPath: r.pending!, dir, log: () => {} });
    expect(c).toEqual({ confirmed: true, missing: [] });
    expect(existsSync(r.pending!)).toBe(false);
    expect(await checkGodRecord(target, { store, identity: A })).toMatchObject({ ok: true, anchor_source: "restore" });
    // the same file again (saved from the printed contents): every write skipped as identical, never refused
    const again = join(into, "again.json"); writeFileSync(again, kept);
    const before = store.writes.length;
    expect(await confirmPending({ store, db: target, identity: A, pendingPath: again, log: () => {} })).toEqual({ confirmed: true, missing: [] });
    expect(store.writes.length).toBe(before);
  });
  it("--receipt checks the file against the record and the cited manifest, and confirms only the entry it names", async () => {
    const store = new MemoryStore();
    const { r, target, dir, into } = await restored(A, null);
    const fields = JSON.parse(readFileSync(r.pending!, "utf8"));
    const forged = (o: Record<string, unknown>) => { const p = join(into, `forged-${Math.random()}.json`); writeFileSync(p, pendingBytes({ ...fields, ...o })); return p; };
    const refused = (p: string, identity: string | null = A) => expect(confirmPending({ store, db: target, identity, pendingPath: p, dir, log: () => {} })).rejects.toThrow(RestoreRefused);
    await refused(forged({ entry_sha256: "0".repeat(64) }));   // no restore entry with that digest
    await refused(forged({ seq: fields.seq + 1 }));
    await refused(forged({ manifest_sha256: "0".repeat(64) }));   // the entry cites another manifest digest
    await refused(forged({ backup: "installer-backup/20000101T000000000Z" }));
    await refused(forged({ source_identity: B }));   // the cited manifest records another source
    await refused(r.pending!, null);   // the target's identity unknown
    await refused(forged({ identity: B }));   // another installation's file, and the target is not descended from it
    expect(store.writes).toEqual([]);
    await expect(confirmPending({ store, db: target, identity: A, pendingPath: join(into, "nothing.json"), log: () => {} })).rejects.toThrow();
  });
  it("a differing file already in the store refuses the confirm step; the restore stands and the pending file is kept", async () => {
    const store = new MemoryStore();
    // the receipt's path is known only after the load; refuse the copy instead, whose path the first write names
    store.beforeWrite = async (path) => { store.files.set(path, { bytes: new TextEncoder().encode("other"), contentType: "application/json" }); };
    const { r, lines, target } = await restored(A, store);
    expect(r).toMatchObject({ confirmed: false });
    expect(existsSync(r.pending!)).toBe(true);
    expect(lines.join("\n")).toMatch(/the confirm step failed .*the restore stands/);
    expect((await target.query<{ n: number }>(`select count(*)::int as n from god_record where entry_kind = 'restore'`)).rows[0].n).toBe(1);
  });
  it("a failing store never refuses the recovery: the restore commits, the pending file stays for --receipt", async () => {
    const store = new MemoryStore(); store.failWrites = true;
    const { r } = await restored(A, store);
    expect(r).toMatchObject({ confirmed: false });
    expect(r.restoreEntry).toBeGreaterThan(0);
    expect(existsSync(r.pending!)).toBe(true);
  });
  it("a target whose project reference cannot be derived is refused before loading", async () => {
    const db = await openLocal(); await seed(db);
    const dir = join(tmp(), "backup-noid"); const b = await takeBackup(db, { dir, migration: "x", sourceIdentity: SRC });
    const target = await openRestoreTarget();
    for (const identity of [null, undefined, "", "not-an-identity"])
      await expect(restoreExport({ source: dirSource(dir), db: target, log: () => {}, manifestSha256: b.manifestSha256, identity, pendingDir: pendingDir() }))
        .rejects.toThrow(/project reference/);
    expect((await target.query<{ n: number }>(`select count(*)::int as n from god_record`)).rows[0].n).toBe(0);
    // the identity derives from the project reference, whichever of the project's URLs names it
    const ref = "abcdefghijklmnopqrst";
    const id = targetIdentity(`https://${ref}.supabase.co`);
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    for (const url of [`postgresql://postgres.${ref}:pw@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`, `postgresql://postgres:pw@db.${ref}.supabase.co:5432/postgres`]) {
      expect(projectRef(url)).toBe(ref); expect(targetIdentity(url)).toBe(id);
    }
    expect(targetIdentity("postgresql://postgres:pw@localhost:5432/postgres")).toBeNull();
  });
  it("every manifest records source_identity; a backup records the installation it was taken from", async () => {
    const { manifestBytes, db } = await restored(A, null, SRC);
    expect(JSON.parse(text(manifestBytes)!).source_identity).toBe(SRC);
    // an installation whose URL names no project reference: the upgrade's backup records no source_identity (M2)
    const dir = join(tmp(), "backup-custom-url");
    await takeBackup(db, { dir, migration: "x", sourceIdentity: installationIdentity(`https://sdd.${FIXTURE_DOMAIN}`) });
    expect(JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"))).not.toHaveProperty("source_identity");
  });
});

describe("a restore of a backup from another installation, and the carry run (reading 2)", () => {
  /** A restored as A with the token, then A's own backup restored into B, with or without the token. */
  async function chain(withToken: boolean) {
    const store = new MemoryStore();
    const first = await restored(A, store);
    const dir = join(tmp(), `backup-of-a-${Math.random().toString(16).slice(2)}`);
    const b = await takeBackup(first.target, { dir, migration: "x", sourceIdentity: A });
    const target = await openRestoreTarget(); const { lines, log } = quiet();
    const r = await restoreExport({ source: dirSource(dir), db: target, log, manifestSha256: b.manifestSha256, identity: B, store: withToken ? store : null, pendingDir: pendingDir() });
    return { store, first, target, dir, r, lines };
  }
  it("the confirm step carries the source installation's receipts and copies for every earlier restore entry, then writes its own", async () => {
    const { store, first, target, r } = await chain(true);
    expect(r.confirmed).toBe(true);
    const e1 = (await target.query<{ e: string }>(`select entry_sha256 as e from god_record where seq = $1`, [first.r.restoreEntry])).rows[0].e;
    // carried unchanged: its bytes still name A, whose upload time explains backups
    expect(text(await store.read(receiptPath(B, first.r.restoreEntry!, e1)))).toBe(text(await store.read(receiptPath(A, first.r.restoreEntry!, e1))));
    expect(await store.read(copyPath(B, first.r.restoreEntry!, e1))).not.toBeNull();
    expect(await checkGodRecord(target, { store, identity: B })).toMatchObject({ ok: true, anchor_source: "restore" });
  });
  it("an earlier restore with no receipt is named while the entry's own receipt is still written; its own pending file confirms it against this descendant target", async () => {
    const store = new MemoryStore();
    const first = await restored(A, null);   // A never confirmed
    const dir = join(tmp(), `backup-of-a-${Math.random().toString(16).slice(2)}`);
    const b = await takeBackup(first.target, { dir, migration: "x", sourceIdentity: A });
    const target = await openRestoreTarget(); const { lines, log } = quiet();
    const r = await restoreExport({ source: dirSource(dir), db: target, log, manifestSha256: b.manifestSha256, identity: B, store, pendingDir: pendingDir() });
    expect(r.confirmed).toBe(true);
    expect(lines.join("\n")).toMatch(new RegExp(`earlier restore entries with no receipt or manifest copy to carry: ${first.r.restoreEntry}`));
    expect(existsSync(r.pending!)).toBe(true);   // kept until the carried files also exist
    expect(await checkGodRecord(target, { store, identity: B })).toMatchObject({ ok: false, first_bad_seq: first.r.restoreEntry, reason: "restore_unconfirmed" });
    // A's pending file against B, descended from A (B's restore cites a manifest whose source_identity is A): written under A
    expect(await confirmPending({ store, db: target, identity: B, pendingPath: first.r.pending!, dir: first.dir, log: () => {} })).toMatchObject({ confirmed: true });
    expect(existsSync(first.r.pending!)).toBe(false);
    expect(await checkGodRecord(first.target, { store, identity: A })).toMatchObject({ ok: true });
    expect(await checkGodRecord(target, { store, identity: B })).toMatchObject({ ok: false, reason: "restore_unconfirmed" });
    // B's own pending file run again carries A's receipt and copy to B, and is then removed
    expect(await confirmPending({ store, db: target, identity: B, pendingPath: r.pending!, log: () => {} })).toEqual({ confirmed: true, missing: [] });
    expect(existsSync(r.pending!)).toBe(false);
    expect(await checkGodRecord(target, { store, identity: B })).toMatchObject({ ok: true });
  });
  it("--carry-from: copies the receipts the store holds under the source after a restore by other means; refuses its own identity, an identity with no evidence, and a target with any other break; a marker makes a second run skip", async () => {
    const store = new MemoryStore();
    const first = await restored(A, store);
    // B: A's database restored by other means (here its backup loaded without a store), so A's receipts are not under B
    const dir = join(tmp(), `backup-of-a-${Math.random().toString(16).slice(2)}`);
    const b = await takeBackup(first.target, { dir, migration: "x", sourceIdentity: A });
    const target = await openRestoreTarget();
    await restoreExport({ source: dirSource(dir), db: target, log: () => {}, manifestSha256: b.manifestSha256, identity: B, store: null, pendingDir: pendingDir() });
    expect(await checkGodRecord(target, { store, identity: B })).toMatchObject({ ok: false, first_bad_seq: first.r.restoreEntry, reason: "restore_unconfirmed" });
    const run = (from: string, identity: string | null = B) => carryFrom({ store, db: target, identity, from, log: () => {} });
    await expect(run(B)).rejects.toThrow(/own identity/);
    await expect(run("cccccccccccccccc")).rejects.toThrow(/neither a backup nor an original receipt/);   // a drill's or an unrelated identity
    await expect(run(A, null)).rejects.toThrow(/project reference/);
    const out = await run(A);
    expect(out.carried.length).toBe(2);   // the receipt and the copy of A's restore
    expect(text(await store.read(markerPath(B, A)))).toBe(text(markerBytes(B, A)));
    expect(JSON.parse(text(markerBytes(B, A))!)).toEqual({ format: "cyberos/god-restore-carry/v1", identity: B, carried_from: A });
    const second = await run(A);
    expect(second.carried).toEqual([]);
    expect(second.written.every(([, how]) => how === "skipped")).toBe(true);
    // A's restore confirmed under B now; B's own restore still waits for its own receipt
    const r = await checkGodRecord(target, { store, identity: B });
    expect(r.first_bad_seq).toBeGreaterThan(first.r.restoreEntry!);
    // a target with another break: refused (a backup of B the record does not hold)
    store.files.set(`exports/${B}/20260101T000000000Z/manifest.json`, { bytes: new TextEncoder().encode(JSON.stringify({ format: "cyberos/export/v1", export_id: "20260101T000000000Z",
      tables: [], god_record: { head: { seq: 999, entry_sha256: "9".repeat(64) }, restores: [], held: true } })), contentType: "application/json" });
    await expect(run(A)).rejects.toThrow(/another break/);
  });
  it("a receipt's and a marker's bytes are fixed by their fields alone", () => {
    const f = { seq: 3, entry_sha256: "d".repeat(64), backup: `${SRC}/20260101T000000000Z`, manifest_sha256: "b".repeat(64), source_identity: SRC, identity: A };
    expect(text(receiptBytes(f))).toBe(text(receiptBytes({ ...f })));
    expect(text(receiptBytes(f))).toBe(`${JSON.stringify({ format: "cyberos/god-restore-receipt/v1", ...f })}\n`);
    expect(() => receiptBytes({ ...f, identity: "x" })).toThrow(/identity/);
    expect(text(markerBytes(B, A))).toBe(text(markerBytes(B, A)));
  });
});

describe("the carry run and the confirm step, review round 1 of v0.26.4 (M1, M3, L4, L6)", () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  const rand = () => Math.random().toString(16).slice(2);
  const C = "cccccccccccccccc"; const D = "dddddddddddddddd";
  const json = (b: Uint8Array) => ({ bytes: b, contentType: "application/json" });
  const entryOf = async (db: Awaited<ReturnType<typeof openLocal>>, seq: number) =>
    (await db.query<{ e: string }>(`select entry_sha256 as e from god_record where seq = $1`, [seq])).rows[0].e;
  /** A backup of `db` (recording `source`) in a new directory, with its manifest's bytes. */
  async function backupOf(db: Awaited<ReturnType<typeof openLocal>>, source: string) {
    const dir = join(tmp(), `backup-${rand()}`);
    const b = await takeBackup(db, { dir, migration: "x", sourceIdentity: source });
    return { dir, b, manifestBytes: new Uint8Array(readFileSync(join(dir, "manifest.json"))) };
  }
  /** `dir` loaded into a new database as B by other means: no restore entry is appended (the target has no record_god_restore). */
  async function byOtherMeans(dir: string, manifestSha256: string) {
    const target = await openRestoreTarget();
    await target.exec("drop function public.record_god_restore(text, text, bigint, text)");
    const r = await restoreExport({ source: dirSource(dir), db: target, log: () => {}, manifestSha256, identity: B, store: null, pendingDir: pendingDir() });
    expect(r.restoreEntry).toBeNull();
    return target;
  }
  /** A backup's manifest put in the store as `identity`'s backup (evidence for the carry run). */
  const putBackup = (store: MemoryStore, identity: string, manifestBytes: Uint8Array) =>
    store.files.set(`exports/${identity}/${JSON.parse(text(manifestBytes)!).export_id}/manifest.json`, json(manifestBytes));

  it("refuses when any break is not a missing receipt, whatever the lowest: an unconfirmed restore below a later altered entry; nothing copied, no marker (M1)", async () => {
    const store = new MemoryStore();
    const first = await restored(A, store);   // A's restore, its original receipt under A
    const { dir, b } = await backupOf(first.target, A);
    const target = await openRestoreTarget();
    const r = await restoreExport({ source: dirSource(dir), db: target, log: () => {}, manifestSha256: b.manifestSha256, identity: B, store: null, pendingDir: pendingDir() });
    expect(r.restoreEntry).toBeGreaterThan(first.r.restoreEntry!);
    // the later entry (B's own restore) altered, its digest not recomputed: the lowest break is still A's restore_unconfirmed
    await target.exec(`alter table god_record disable trigger god_record_no_change; update god_record set occurred_at = occurred_at + interval '1 second' where seq = ${r.restoreEntry};
      alter table god_record enable always trigger god_record_no_change;`);
    expect(await checkGodRecord(target, { store, identity: B })).toMatchObject({ ok: false, first_bad_seq: first.r.restoreEntry, reason: "restore_unconfirmed" });
    const writes = store.writes.length;
    await expect(carryFrom({ store, db: target, identity: B, from: A, log: () => {} })).rejects.toThrow(new RegExp(`another break .*the chain at entry ${r.restoreEntry}`));
    expect(store.writes.length).toBe(writes);
    expect(store.files.has(markerPath(B, A))).toBe(false);
  });

  it("a receipt counts only when its name's entry is the record's and its bytes name that entry: a match by number alone, or bytes naming another entry, is no evidence and is not carried (L4)", async () => {
    const store = new MemoryStore();
    const first = await restored(A, null);
    const { dir, b } = await backupOf(first.target, A);
    const target = await byOtherMeans(dir, b.manifestSha256);
    const k = first.r.restoreEntry!; const e = await entryOf(target, k);
    const fields = { ...JSON.parse(readFileSync(first.r.pending!, "utf8")), identity: C };
    delete fields.format;
    const other = "e".repeat(64);
    store.files.set(receiptPath(C, k, other), json(receiptBytes({ ...fields, entry_sha256: other })));   // the entry's number, another digest
    store.files.set(receiptPath(C, k, e), json(receiptBytes({ ...fields, seq: k + 1 })));               // the right name, bytes naming another entry
    const writes = store.writes.length;
    await expect(carryFrom({ store, db: target, identity: B, from: C, log: () => {} })).rejects.toThrow(/neither a backup nor an original receipt/);
    expect(store.writes.length).toBe(writes);
    expect(store.files.has(markerPath(B, C))).toBe(false);
    // the same entry's own receipt under C, its bytes naming it: evidence, carried; the other two are not
    store.files.set(receiptPath(C, k, e), json(receiptBytes(fields)));
    const out = await carryFrom({ store, db: target, identity: B, from: C, log: () => {} });
    expect(out.carried).toEqual([receiptPath(B, k, e)]);
    expect(await store.read(receiptPath(B, k, other))).toBeNull();
  });

  it("refuses a drill's identity whose original receipt is of its own restore entry and whose other receipts are carried copies: nothing copied, no marker; its entry with another digest stays unconfirmed", async () => {
    const store = new MemoryStore();
    const first = await restored(A, store);
    const { dir, b } = await backupOf(first.target, A);
    // the drill: A's backup restored as D with the token (A's receipt carried to D, D's own receipt of its restore entry k)
    const drill = await openRestoreTarget();
    const d = await restoreExport({ source: dirSource(dir), db: drill, log: () => {}, manifestSha256: b.manifestSha256, identity: D, store, pendingDir: pendingDir() });
    expect(d.confirmed).toBe(true);
    // B: the same backup restored without the token; its restore entry has D's number and another digest
    const target = await openRestoreTarget();
    const r = await restoreExport({ source: dirSource(dir), db: target, log: () => {}, manifestSha256: b.manifestSha256, identity: B, store: null, pendingDir: pendingDir() });
    expect(r.restoreEntry).toBe(d.restoreEntry);
    expect(await entryOf(target, r.restoreEntry!)).not.toBe(await entryOf(drill, d.restoreEntry!));
    const writes = store.writes.length;
    await expect(carryFrom({ store, db: target, identity: B, from: D, log: () => {} })).rejects.toThrow(/neither a backup nor an original receipt/);
    expect(store.writes.length).toBe(writes);
    expect(store.files.has(markerPath(B, D))).toBe(false);
    expect((await checkGodRecord(target, { store, identity: B })).reason).toBe("restore_unconfirmed");
  });

  it("a carry that copies nothing still writes the marker, which makes the target descended: the source's pending file then confirms; a second carry copies the receipt; the marker raises no receipt rule; a later target restored by the tool carries it on", async () => {
    const store = new MemoryStore();
    const first = await restored(A, null);   // A never confirmed: no receipt anywhere
    const { dir, b, manifestBytes } = await backupOf(first.target, A);
    putBackup(store, A, manifestBytes);   // A's backup, which B's record holds: the evidence
    const target = await byOtherMeans(dir, b.manifestSha256);
    const k = first.r.restoreEntry!; const e = await entryOf(target, k);
    // a receipt under A of the same number with another digest: never carried
    const fields = { ...JSON.parse(readFileSync(first.r.pending!, "utf8")) }; delete fields.format;
    store.files.set(receiptPath(A, k, "e".repeat(64)), json(receiptBytes({ ...fields, entry_sha256: "e".repeat(64) })));
    const out = await carryFrom({ store, db: target, identity: B, from: A, log: () => {} });
    expect(out.carried).toEqual([]);
    expect(out.written).toEqual([[markerPath(B, A), "written"]]);
    expect(await checkGodRecord(target, { store, identity: B })).toMatchObject({ ok: false, first_bad_seq: k, reason: "restore_unconfirmed" });
    // A's own pending file against B: descended through the marker alone (B's record has no restore entry of its own)
    expect(await confirmPending({ store, db: target, identity: B, pendingPath: first.r.pending!, dir: first.dir, log: () => {} })).toEqual({ confirmed: true, missing: [] });
    expect(await store.read(receiptPath(A, k, e))).not.toBeNull();
    const again = await carryFrom({ store, db: target, identity: B, from: A, log: () => {} });
    expect(again.carried.sort()).toEqual([copyPath(B, k, e), receiptPath(B, k, e)].sort());
    expect(again.written).toContainEqual([markerPath(B, A), "skipped"]);
    expect(await store.read(receiptPath(B, k, "e".repeat(64)))).toBeNull();
    // the marker beside the receipts: no receipt rule, the check is clean
    expect(await checkGodRecord(target, { store, identity: B })).toMatchObject({ ok: true, first_bad_seq: null });
    // a later target restored by the tool from B's backup: its confirm step carries A's receipt on from B
    const later = await backupOf(target, B);
    const into = await openRestoreTarget();
    const r = await restoreExport({ source: dirSource(later.dir), db: into, log: () => {}, manifestSha256: later.b.manifestSha256, identity: C, store, pendingDir: pendingDir() });
    expect(r.confirmed).toBe(true);
    expect(await checkGodRecord(into, { store, identity: C })).toMatchObject({ ok: true, first_bad_seq: null });
  });

  it("a differing file already in the store during a carry refuses it, with no marker", async () => {
    const store = new MemoryStore();
    const first = await restored(A, store);
    const { dir, b } = await backupOf(first.target, A);
    const target = await byOtherMeans(dir, b.manifestSha256);
    const k = first.r.restoreEntry!; const e = await entryOf(target, k);
    store.files.set(copyPath(B, k, e), json(new TextEncoder().encode("other")));
    await expect(carryFrom({ store, db: target, identity: B, from: A, log: () => {} })).rejects.toThrow(/already holds other bytes/);
    expect(store.files.has(markerPath(B, A))).toBe(false);
  });

  it("--carry-from and --receipt need the store's token, refused before the target is opened", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    const target = "postgresql://postgres:pw@db.abcdefghijklmnopqrst.supabase.co:5432/postgres";   // never connected: refused first
    await expect(main(["--target", target, "--carry-from", A])).rejects.toThrow(/BLOB_READ_WRITE_TOKEN is not set/);
    await expect(main(["--target", target, "--receipt", join(pendingDir(), "x.json")])).rejects.toThrow(/BLOB_READ_WRITE_TOKEN is not set/);
  });

  it("the confirm step names an earlier entry missing unless both its receipt and its manifest copy exist or are carried; the pending file is kept (L6)", async () => {
    const store = new MemoryStore();
    const first = await restored(A, store);
    const k = first.r.restoreEntry!; const e = await entryOf(first.target, k);
    store.files.delete(copyPath(A, k, e));   // A's receipt stays, its manifest copy is gone
    const { dir, b } = await backupOf(first.target, A);
    const target = await openRestoreTarget(); const { lines, log } = quiet();
    const r = await restoreExport({ source: dirSource(dir), db: target, log, manifestSha256: b.manifestSha256, identity: B, store, pendingDir: pendingDir() });
    expect(r.confirmed).toBe(true);
    expect(lines.join("\n")).toMatch(new RegExp(`earlier restore entries with no receipt or manifest copy to carry: ${k}`));
    expect(existsSync(r.pending!)).toBe(true);
    expect(await checkGodRecord(target, { store, identity: B })).toMatchObject({ ok: false, first_bad_seq: k, reason: "restore_unconfirmed" });
  });
});

describe("restore chains (M3)", () => {
  const backupOf = async (db: Awaited<ReturnType<typeof openLocal>>, source: string) => {
    const dir = join(tmp(), `backup-${Math.random().toString(16).slice(2)}`);
    return { dir, b: await takeBackup(db, { dir, migration: "x", sourceIdentity: source }) };
  };
  const into = async (dir: string, sha: string, identity: string, store: MemoryStore | null) => {
    const target = await openRestoreTarget(); const { lines, log } = quiet();
    return { target, lines, r: await restoreExport({ source: dirSource(dir), db: target, log, manifestSha256: sha, identity, store, pendingDir: pendingDir() }) };
  };
  it("three projects, two restores unconfirmed: the third's confirm step names both; each pending file confirms against the last target, and its own then carries both", async () => {
    const store = new MemoryStore(); const C = "cccccccccccccccc";
    const a = await restored(A, null);
    const ab = await backupOf(a.target, A); const b = await into(ab.dir, ab.b.manifestSha256, B, null);
    const bc = await backupOf(b.target, B); const c = await into(bc.dir, bc.b.manifestSha256, C, store);
    expect(c.r.confirmed).toBe(true);
    expect(c.lines.join("\n")).toMatch(new RegExp(`no receipt or manifest copy to carry: ${a.r.restoreEntry}, ${b.r.restoreEntry}`));
    expect(existsSync(c.r.pending!)).toBe(true);
    expect(await checkGodRecord(c.target, { store, identity: C })).toMatchObject({ ok: false, first_bad_seq: a.r.restoreEntry, reason: "restore_unconfirmed" });
    const run = (pendingPath: string, dir: string | null = null) => confirmPending({ store, db: c.target, identity: C, pendingPath, dir, log: () => {} });
    // A's pending file cannot yet prove C descended from A: B's restore's cited manifest is in no store yet
    await expect(run(a.r.pending!, a.dir)).rejects.toThrow(/not restored from it.*run its pending file with --receipt first, then this one, then the target's own again/);
    // B's pending file against C (C's restore's manifest copy records B), then C's again, which carries B's receipt and copy to C
    expect(await run(b.r.pending!, ab.dir)).toEqual({ confirmed: true, missing: [a.r.restoreEntry] });
    expect(await run(c.r.pending!)).toEqual({ confirmed: true, missing: [a.r.restoreEntry] });
    // now A's (B's restore's manifest copy under C records A); then B's and C's again carry A's receipt along the chain
    expect(await run(a.r.pending!, a.dir)).toEqual({ confirmed: true, missing: [] });
    expect(await run(b.r.pending!)).toEqual({ confirmed: true, missing: [] });
    expect(await run(c.r.pending!)).toEqual({ confirmed: true, missing: [] });
    expect(existsSync(c.r.pending!)).toBe(false);
    expect(await checkGodRecord(c.target, { store, identity: C })).toMatchObject({ ok: true, first_bad_seq: null });
  });
  it("a restore into the same identity while an earlier entry lacks a receipt: that entry is named, the pending file kept; confirmed, the second run is clean", async () => {
    const store = new MemoryStore();
    const a = await restored(A, null);
    const aa = await backupOf(a.target, A); const again = await into(aa.dir, aa.b.manifestSha256, A, store);
    expect(again.r.confirmed).toBe(true);
    expect(again.lines.join("\n")).toMatch(new RegExp(`no receipt or manifest copy to carry: ${a.r.restoreEntry}`));
    expect(existsSync(again.r.pending!)).toBe(true);
    expect(await confirmPending({ store, db: again.target, identity: A, pendingPath: a.r.pending!, dir: a.dir, log: () => {} })).toEqual({ confirmed: true, missing: [] });
    expect(await confirmPending({ store, db: again.target, identity: A, pendingPath: again.r.pending!, log: () => {} })).toEqual({ confirmed: true, missing: [] });
    expect(await checkGodRecord(again.target, { store, identity: A })).toMatchObject({ ok: true, first_bad_seq: null });
  });
});

describe("the receipt step's failures (M3)", () => {
  it("a pending file that cannot be written beside a read-only backup goes to --pending-dir; the contents printed, saved as a file, confirm it", async () => {
    const db = await openLocal(); await seed(db);
    const parent = mkdtempSync(join(tmpdir(), "god-ro-")); const dir = join(parent, "backup");
    const b = await takeBackup(db, { dir, migration: "x", sourceIdentity: SRC });
    const into = pendingDir(); const { lines, log } = quiet();
    const target = await openRestoreTarget();
    chmodSync(parent, 0o555);
    let r: Awaited<ReturnType<typeof restoreExport>>;
    try { r = await restoreExport({ source: dirSource(dir), db: target, log, manifestSha256: b.manifestSha256, identity: A, store: null, pendingDir: into }); }
    finally { chmodSync(parent, 0o755); }
    expect(dirname(r.pending!)).toBe(into);
    expect(existsSync(join(parent, pendingName(r.restoreEntry!, JSON.parse(readFileSync(r.pending!, "utf8")).entry_sha256)))).toBe(false);
    const printed = lines.find((l) => l.includes("cyberos/god-restore-pending/v1"))!;
    const saved = join(pendingDir(), "saved.json"); writeFileSync(saved, `${printed.slice(printed.indexOf("{")).trim()}\n`);
    const store = new MemoryStore();
    expect(await confirmPending({ store, db: target, identity: A, pendingPath: saved, dir, log: () => {} })).toEqual({ confirmed: true, missing: [] });
    expect(await checkGodRecord(target, { store, identity: A })).toMatchObject({ ok: true });
  });

  it("a source with no directory (as --blob) whose store fails after the commit: the restore stands, the pending file is in --pending-dir", async () => {
    const db = await openLocal(); await seed(db);
    const dir = join(tmp(), "backup-blob"); const b = await takeBackup(db, { dir, migration: "x", sourceIdentity: SRC });
    const store = new MemoryStore(); store.failWrites = true;
    const into = pendingDir(); const { lines, log } = quiet();
    const target = await openRestoreTarget();
    const r = await restoreExport({ source: { read: dirSource(dir).read }, db: target, log, manifestSha256: b.manifestSha256, identity: A, store, pendingDir: into });
    expect(r).toMatchObject({ confirmed: false });
    expect(dirname(r.pending!)).toBe(into);
    expect(existsSync(r.pending!)).toBe(true);
    expect(lines.join("\n")).toMatch(/the confirm step failed .*the restore stands/);
    expect((await target.query<{ n: number }>(`select count(*)::int as n from god_record where entry_kind = 'restore'`)).rows[0].n).toBe(1);
  });

  it("a receipt that cannot be read makes the check say the store could not be read, never a pass or a break of the rules", async () => {
    const store = new MemoryStore();
    const { r, target } = await restored(A, store);
    const e = await target.query<{ e: string }>(`select entry_sha256 as e from god_record where seq = $1`, [r.restoreEntry]);
    store.failReads.add(receiptPath(A, r.restoreEntry!, e.rows[0].e));
    expect(await checkGodRecord(target, { store, identity: A })).toMatchObject({ store_unreadable: expect.stringMatching(/could not be read/) });
  });
});
