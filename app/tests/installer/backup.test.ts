// Installer backup (T-DIST01-06): on PGlite, a backup taken by the installer restores into a fresh database with every
// table equal; its files are those the logical export writes (src/domain/export.ts buildExport, parity checked); the
// fingerprint sees a write that lands after the backup.
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SCHEMA_MIGRATION, buildExport, type Snapshot } from "@/domain/export";
import { openLocal, seed, U, openRestoreTarget } from "../db";
import { buildBackup, changedTables, fingerprint, takeBackup } from "../../installer/backup.mjs";
import { dirSource, restoreExport } from "../../installer/restore-export.mjs";
import { restoredTableRows, tableRows } from "./_installed";
import { tmp } from "./_world";
import { teamFixtures } from "../team-fixtures";
/** The restore's target in the tests: an identity as one derived from a project reference, and a directory of its own for the
 *  pending receipt file (revision v0.26.4 reading 2). */
const RESTORE_TARGET = () => ({ identity: "0123456789abcdef", pendingDir: tmp() });

describe("the installer's backup", () => {
  it("restores into a fresh database with every table equal", async () => {
    const db = await openLocal();
    await seed(db);
    const dir = join(tmp(), "backup");
    const b = await takeBackup(db, { dir, migration: "0094" });
    expect(b.rows).toBeGreaterThan(0);
    const target = await openRestoreTarget();
    await restoreExport({ ...RESTORE_TARGET(), source: dirSource(dir), db: target, log: () => {}, manifestSha256: b.manifestSha256 });
    // besides the restore's own GOD record entry (T-GOD02-06); the target's installation id is its own (REQ-ENT-02)
    expect(await restoredTableRows(target, ["installation"])).toEqual(await tableRows(db, ["installation"]));
  });
  it("writes the files the logical export writes (buildExport parity)", async () => {
    const db = await openLocal();
    await seed(db);
    const snap = (await db.query<{ s: Snapshot }>("select export_snapshot() as s")).rows[0].s;
    const meta = { identity: "x", exportId: "20261029T000000000Z", startedAt: "2026-10-29T00:00:00.000Z" };
    const mine = buildBackup(snap, { ...meta, migration: SCHEMA_MIGRATION, store: "s", sourceIdentity: meta.identity });   // both record the installation (v0.26.4)
    const theirs = buildExport(snap, meta);
    expect(mine.files.map((f) => [f.path, Buffer.from(f.bytes).toString("hex")])).toEqual(theirs.files.map((f) => [f.path.slice(`exports/x/${meta.exportId}/`.length), Buffer.from(f.bytes).toString("hex")]));
    expect({ ...mine.manifest, store: theirs.manifest.store }).toEqual(theirs.manifest);
  });
  it("its fingerprint sees a write after the backup, and not the flag's own writes", async () => {
    const db = await openLocal();
    await seed(db);
    const before = await fingerprint(db);
    await db.query(`select set_maintenance(true, 'upgrade', $1, $2)`, [U.stephen, randomUUID()]);
    expect(changedTables(before, await fingerprint(db))).toEqual([]);
    await db.query(`select set_maintenance(false, null, $1, $2)`, [U.stephen, randomUUID()]);
    await db.exec(`insert into projects (name, created_by) values ('Late project', '${U.stephen}')`);
    expect(changedTables(before, await fingerprint(db))).toEqual(["projects"]);
  });
});

// T-KEYS01-07 (REQ-KEY-08, AC-KEY-03; ADR-010 point 6; 0118): the backup and its fingerprint leave provider_keys out through
// export_excluded_tables(), as export_snapshot() does; a backup taken with seeded keys restores with an empty key table.
describe("the installer's backup holds no provider key", () => {
  it("seeded keys: no provider_keys file or fingerprint entry; the restore's key table is empty, every other table equal", async () => {
    const db = await openLocal();
    await seed(db);
    const p = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ('c', 'cloud:anthropic', 'cloud', 'm', repeat('a', 64)) returning id`)).rows[0].id;
    await db.query(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values ($1, $2, 'organization', 'anthropic', 'saved', repeat('C', 40), repeat('N', 16), 1, $3)`,
      [randomUUID(), p, U.stephen]);
    expect(Object.keys(await fingerprint(db))).not.toContain("provider_keys");
    const dir = join(tmp(), "backup-keys");
    const b = await takeBackup(db, { dir, migration: SCHEMA_MIGRATION });
    const { readdirSync, readFileSync } = await import("node:fs");
    expect(readdirSync(join(dir, "tables"))).not.toContain("provider_keys.ndjson");
    expect(readdirSync(join(dir, "tables")).map((f) => readFileSync(join(dir, "tables", f), "utf8")).join("")).not.toContain("CCCCCCCC");
    const target = await openRestoreTarget();
    await restoreExport({ ...RESTORE_TARGET(), source: dirSource(dir), db: target, log: () => {}, manifestSha256: b.manifestSha256 });
    expect((await target.query(`select count(*)::int as n from provider_keys`)).rows).toEqual([{ n: 0 }]);
    expect(await restoredTableRows(target, ["provider_keys", "installation"])).toEqual(await tableRows(db, ["provider_keys", "installation"]));   // the target's installation id is its own (REQ-ENT-02)
  });
  it("an old package that names a revision of another package is restored as it is", async () => {
    // the key packages_current_of_package_fk is not validated, so an installation can have such a row from before 0275
    const db = await openLocal();
    await seed(db);
    const g = teamFixtures(() => db as never);
    const [x, y] = [await g.project(U.stephen), await g.project(U.stephen)];
    const r = await g.revision(y.pkg, U.stephen);
    const key = "alter table packages add constraint packages_current_of_package_fk foreign key (current_approved_revision, id) references package_revisions (id, package_id) not valid";
    await db.exec("alter table packages drop constraint packages_current_of_package_fk");
    await db.query("update packages set current_approved_revision = $1 where id = $2", [r.id, x.pkg]);
    await db.exec(key);
    const dir = join(tmp(), "backup-old-row");
    const b = await takeBackup(db, { dir, migration: SCHEMA_MIGRATION });
    const target = await openRestoreTarget();
    await restoreExport({ ...RESTORE_TARGET(), source: dirSource(dir), db: target, log: () => {}, manifestSha256: b.manifestSha256 });
    expect((await target.query("select current_approved_revision as r from packages where id = $1", [x.pkg])).rows).toEqual([{ r: r.id }]);
  });
});
