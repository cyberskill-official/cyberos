// T-MOD01-04 deciding evidence, backups with a module off (spec §24 REQ-MOD-05, AC-MOD-04; ADR-014 point 6; plan §6 row MOD-04): the
// installer's backup (installer/backup.mjs takeBackup, the one an upgrade takes) read while `sdd` is off, with `evolve` on and with
// both off, holds a file for every record kind of every module, SDD's included, and its fingerprint (the upgrade's no-writes check)
// covers SDD's kinds as the core's; restored into an empty database (installer/restore-export.mjs, the declared core writer
// `restore`) every table is equal to the source's, every SDD record included, the module states read as they were, SDD still
// refuses a write there until S switches it on, and then accepts it. On PGlite, synthetic records only.
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { SCHEMA_MIGRATION } from "@/domain/export";
import { MODULES } from "@/domain/modules";
import { asRole, openLocal, seed, U, openRestoreTarget, entitleModules } from "../db";
import { fingerprint, takeBackup } from "../../installer/backup.mjs";
import { dirSource, excludedTables, restoreExport } from "../../installer/restore-export.mjs";
import { restoredTableRows, tableRows } from "./_installed";
import { tmp } from "./_world";
import { mkdtempSync as mkdtempPending } from "node:fs";
import { tmpdir as tmpdirPending } from "node:os";
import { join as joinPending } from "node:path";
/** The restore's target in the tests: an identity as one derived from a project reference, and a directory of its own for the
 *  pending receipt file (revision v0.26.4 reading 2). */
const RESTORE_TARGET = () => ({ identity: "0123456789abcdef", pendingDir: mkdtempPending(joinPending(tmpdirPending(), "god-pending-")) });

const SDD = MODULES.find((m) => m.id === "sdd")!;
const OFF = /\[module:sdd:off\]/;
/** The flag's own writes and the attachment read log, which the fingerprint leaves out (installer/backup.mjs FLAG_WRITES). */
const NOT_FINGERPRINTED = ["maintenance_windows", "request_log", "object_access_log"];

/** An installation with SDD records of several kinds: the seed's project, memberships and approver, a package with a revision and
 *  a gate verdict, an inference job with its reservation's profile, a person's notice setting and the notice job's kept count. */
async function withRecords(): Promise<PGlite> {
  const db = await openLocal();
  const { project } = await seed(db);
  const subject = "b".repeat(64);
  const pkg = (await db.query<{ id: string }>(`insert into packages (project_id, title, created_by) values ($1, 'Seeded package', $2) returning id`, [project, U.stephen])).rows[0].id;
  const rev = (await db.query<{ id: string }>(`insert into package_revisions (package_id, project_id, rev, content, content_sha256, status, created_by)
    values ($1, $2, 1, '{}'::jsonb, $3, 'approved', $4) returning id`, [pkg, project, subject, U.stephen])).rows[0].id;
  await db.query(`insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id)
    values ($1, $2, $3, 1, 'approve', $4, $5, $6)`, [project, pkg, rev, subject, U.stephen, randomUUID()]);
  await db.query(`insert into person_notice_settings (user_id, email_on, request_id) values ($1, false, $2)`, [U.demo, randomUUID()]);
  await db.query(`insert into notice_observations (user_id, last_count, observed_at) values ($1, 3, '2026-12-01T00:00:00Z')`, [U.stephen]);
  return db;
}
const states = async (db: PGlite) => (await db.query<{ sdd: string; evolve: string }>(`select module_state('sdd') as sdd, module_state('evolve') as evolve`)).rows[0];
const set = (db: PGlite, m: string, s: string) => db.query(`select set_module_state($1, $2, $3, $4)`, [m, s, U.stephen, randomUUID()]);
const sddRows = async (db: PGlite) => {
  const out: Record<string, number> = {};
  for (const t of SDD.recordKinds) out[t] = (await db.query<{ n: number }>(`select count(*)::int as n from public."${t}"`)).rows[0].n;
  return out;
};

describe.each([
  { label: "sdd off and evolve on", evolve: "on" },
  { label: "both off", evolve: "off" },
])("the installer's backup with $label (REQ-MOD-05, AC-MOD-04)", ({ evolve }) => {
  it("holds a file for every record kind, SDD's included, and its fingerprint covers SDD's kinds", async () => {
    const db = await withRecords();
    await set(db, "sdd", "off"); if (evolve === "on") await set(db, "evolve", "on");
    expect(await states(db)).toEqual({ sdd: "off", evolve });
    const dir = join(tmp(), "backup");
    const b = await takeBackup(db, { dir, migration: SCHEMA_MIGRATION });
    const files = readdirSync(join(dir, "tables")).map((f) => f.replace(/\.ndjson$/, ""));
    const excluded = await excludedTables(db);   // the tables no copy holds (0118): the core's provider_keys only
    expect(excluded.filter((t: string) => SDD.recordKinds.includes(t))).toEqual([]);
    for (const m of MODULES) for (const t of m.recordKinds.filter((k) => !excluded.includes(k))) expect(files, `${m.id}: ${t}`).toContain(t);
    const fp = Object.keys(await fingerprint(db));
    for (const t of SDD.recordKinds.filter((k) => !NOT_FINGERPRINTED.includes(k))) expect(fp, t).toContain(t);
    expect(b.rows).toBeGreaterThan(0);
  });

  it("restored into an empty database: every table equal, every SDD record there, the states as they were; SDD refuses until switched on", async () => {
    const db = await withRecords();
    const before = await sddRows(db);
    for (const t of ["projects", "memberships", "approver_assignments", "packages", "package_revisions", "decisions", "person_notice_settings", "notice_observations"])
      expect(before[t], t).toBeGreaterThan(0);
    await set(db, "sdd", "off"); if (evolve === "on") await set(db, "evolve", "on");
    const dir = join(tmp(), "backup");
    const b = await takeBackup(db, { dir, migration: SCHEMA_MIGRATION });
    const target = await openRestoreTarget();
    await restoreExport({ ...RESTORE_TARGET(), source: dirSource(dir), db: target, log: () => {}, manifestSha256: b.manifestSha256 });
    // besides the restore's own GOD record entry and its event (T-GOD02-06)
    expect(await restoredTableRows(target, ["provider_keys", "installation"])).toEqual(await tableRows(db, ["provider_keys", "installation"]));   // the target's installation id is its own (REQ-ENT-02)
    expect(await sddRows(target)).toEqual(before);
    // A restore into a new project is a new installation (REQ-ENT-02). The export's files name the source's id. Thus no module is
    // entitled in the target, and each module is off. S's switch rows stay. A file for the target's own id lets S switch the
    // modules on again. A new file switches no module on by itself (AC-ENT-01).
    expect(await states(target)).toEqual({ sdd: "off", evolve: "off" });
    await entitleModules(target, ["sdd", "evolve"]);
    expect(await states(target)).toEqual({ sdd: "off", evolve: "off" });
    if (evolve === "on") { await set(target, "evolve", "on"); expect(await states(target)).toEqual({ sdd: "off", evolve: "on" }); }
    // SDD is off there as it was here: a request's write (service_role) is refused; the restore wrote as the owner's role
    const project = (await target.query<{ id: string }>(`select id from projects limit 1`)).rows[0].id;
    await expect(asRole(target, "service_role", () => target.query(`update projects set name = name where id = $1`, [project]))).rejects.toThrow(OFF);
    await set(target, "sdd", "on");
    await target.query(`update projects set name = 'Renamed after the restore' where id = $1`, [project]);
    expect((await target.query<{ name: string }>(`select name from projects where id = $1`, [project])).rows[0].name).toBe("Renamed after the restore");
  });
});
