// The restore's receipt (T-GOD02-06; revision v0.26.4 readings 1, 2, 7 and 8), on PGlite with an in-memory store: every restore
// writes the pending receipt file right after the load commits and prints it, then runs the one confirm step (the receipt last, a copy
// of the cited manifest, identical files skipped, differing ones refused, the pending file removed once every write succeeded); without
// the store's token the entry is restore_unconfirmed until `--receipt` confirms it; a pending file of another installation confirms
// only against a descendant target; `--carry-from` copies a source's receipts after a restore by other means, with its three refusals
// and its marker; a target whose identity cannot be derived is refused before loading.
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { openLocal, seed } from "../db";
import { takeBackup } from "../../installer/backup.mjs";
import { carryFrom, confirmPending, dirSource, restoreExport, RestoreRefused } from "../../installer/restore-export.mjs";
import { checkGodRecord, copyPath, markerBytes, markerPath, pendingBytes, pendingName, projectRef, receiptBytes, receiptPath,
  targetIdentity } from "../../installer/god-anchor.mjs";
import { MemoryStore } from "../mirror-fakes";
import { tmp } from "./_world";

const SRC = "1111111111111111"; const A = "aaaaaaaaaaaaaaaa"; const B = "bbbbbbbbbbbbbbbb";
const pendingDir = () => mkdtempSync(join(tmpdir(), "god-pending-"));
const text = (b: Uint8Array | null) => (b ? new TextDecoder().decode(b) : null);
const quiet = () => { const lines: string[] = []; return { lines, log: (s: string) => { lines.push(s); } }; };

/** A seeded database's backup (its manifest recording `source`) restored into a new database as `identity`, with `store` or none. */
async function restored(identity: string, store: MemoryStore | null, source = SRC) {
  const db = await openLocal(); await seed(db);
  const dir = join(tmp(), `backup-${identity}-${Math.random().toString(16).slice(2)}`);
  const b = await takeBackup(db, { dir, migration: "x", sourceIdentity: source });
  const target = await openLocal(); const into = pendingDir(); const { lines, log } = quiet();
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
    const target = await openLocal();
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
    const { manifestBytes } = await restored(A, null, SRC);
    expect(JSON.parse(text(manifestBytes)!).source_identity).toBe(SRC);
  });
});

describe("a restore of a backup from another installation, and the carry run (reading 2)", () => {
  /** A restored as A with the token, then A's own backup restored into B, with or without the token. */
  async function chain(withToken: boolean) {
    const store = new MemoryStore();
    const first = await restored(A, store);
    const dir = join(tmp(), `backup-of-a-${Math.random().toString(16).slice(2)}`);
    const b = await takeBackup(first.target, { dir, migration: "x", sourceIdentity: A });
    const target = await openLocal(); const { lines, log } = quiet();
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
    const target = await openLocal(); const { lines, log } = quiet();
    const r = await restoreExport({ source: dirSource(dir), db: target, log, manifestSha256: b.manifestSha256, identity: B, store, pendingDir: pendingDir() });
    expect(r.confirmed).toBe(true);
    expect(lines.join("\n")).toMatch(new RegExp(`earlier restore entries with no receipt to carry: ${first.r.restoreEntry}`));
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
    const target = await openLocal();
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
