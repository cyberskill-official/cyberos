// Installer upgrade and restore (T-DIST01-06; ADR-009 Decision 3; REQ-DIST-06; AC-DIST-04, plan §6 DIST-04).
// upgrade, in this order: the operator, an S, names the target release (authorization, recorded in the report) → the
// backup, verified readable → the recovery flag on (DEC-126: writes refused) → proof that no write landed between the
// backup and the flag → apply (migration list, dry run, push, migration list: installer/apply.mjs) → verify → deploy the
// new application build → the flag off → upgrade-report.json. A failure before apply clears the flag and changes nothing.
// A failure after apply (the push started, verify failed or the deploy failed) leaves the flag on and the old application
// serving read-only, prints the restore procedure and stops: the new application is never deployed over a failed check.
// restore brings a database back to an upgrade's backup: onto a new, empty project, the release it was taken from is
// applied (its migrations, no first-owner step: the backup carries the settings row), then the backup is loaded
// (installer/restore-export.mjs) and verified. Forward-only: no down-migrations.
import { randomUUID } from "node:crypto";
import { ApplyError, applyRelease, readAppliedMigrations } from "./apply.mjs";
import { BackupError, changedTables, fingerprint, takeBackup } from "./backup.mjs";
import { DeployError, deployBuild } from "./deploy.mjs";
import { dirSource, restoreExport } from "./restore-export.mjs";
import { readOnly, verifyDatabase, verifySignIn } from "./verify.mjs";

export class UpgradeError extends Error {
  constructor(message) { super(message); this.name = "UpgradeError"; }
}

const at = () => new Date().toISOString();
const code = (e) => [/^(ERR_[A-Z_]{1,40})\b/.exec(String(e?.message ?? ""))?.[1], typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : null].filter(Boolean).join(", ");

/** The restore procedure printed when an upgrade fails after the database changed. */
export function restoreProcedure({ fromVersion, backupDir, manifestSha256 }) {
  return [
    "The database was changed and the recovery flag stays on: writes are refused, the old application keeps serving read-only.",
    "To bring the database back to the backup taken before this upgrade:",
    "  1. Create a new, empty Supabase project, and a configuration file naming it (the same values otherwise).",
    `  2. node installer/cli.mjs restore --archive <the sdd ${fromVersion ?? "release"} archive you upgraded from> --signature <its .sig>`,
    `       --backup ${backupDir} --manifest-sha256 ${manifestSha256} --config <that file> --operator <your name>`,
    "  3. Point the application at the new project (its Supabase URL and keys in the hosting settings) and deploy the release you",
    "     upgraded from with its own installer; the old project stays as it is, for the record.",
  ];
}

/**
 * Upgrade the configured installation to `release`. `operator` is an S's email (the recovery flag's actor), `backupDir`
 * a new directory for the backup. Returns {steps, checks, outcome, flagOn, restore, backup}; `restore` holds the procedure
 * lines when the database changed and the upgrade did not complete.
 */
export async function upgrade({ release, values, catalog, connect, runCli, runVercel, fetch, operator, backupDir, fromVersion, log = () => {}, ambient = process.env }) {
  const ca = (await import("node:fs")).readFileSync(values.SDD_DATABASE_CA_FILE, "utf8");
  const withClient = async (fn) => {
    const c = await connect(values.SDD_DATABASE_URL, { ca });
    try { await c.connect(); return await fn(c); } finally { await c.end?.().catch(() => {}); }
  };
  const steps = [], checks = [];
  const ok = (step, detail) => steps.push({ step, result: "ok", detail, at: at() });
  const failed = (step, detail) => steps.push({ step, result: "failed", detail, at: at() });
  let actor, backup, flagOn = false;
  const target = release.manifest.version;
  const flag = async (active) => withClient(async (c) => {
    const r = (await c.query("select set_maintenance($1, $2, $3, $4) as r", [active, active ? `upgrade to sdd ${target}` : null, actor, randomUUID()])).rows[0]?.r;
    if (!r || !["set", "unchanged", "cleared"].includes(r.status)) throw new UpgradeError("the recovery flag did not change");
    flagOn = active;
  });
  const stopBeforeApply = async (step, detail) => {
    failed(step, detail);
    if (flagOn) {
      try { await flag(false); ok("recovery flag off", "cleared: nothing was changed"); }
      catch (e) { failed("recovery flag off", `could not clear it (${code(e) || "failed"}); S clears it in the GUI`); }
    }
    return { steps, checks, outcome: "upgrade failed before apply; nothing was changed", flagOn, restore: null, backup };
  };
  const stopAfterApply = (outcome) => ({ steps, checks, outcome, flagOn, backup,
    restore: restoreProcedure({ fromVersion, backupDir, manifestSha256: backup.manifestSha256 }) });

  // authorization: an S names the target (the cli has checked the named version equals the release's)
  try {
    actor = await withClient(async (c) => (await c.query(`select u.id from users u join org_admins a on a.user_id = u.id where lower(u.email) = lower($1)`, [operator])).rows[0]?.id);
    if (!actor) return stopBeforeApply("authorization", "the operator is not an organization admin (S) of this installation");
    const open = await withClient(async (c) => (await c.query(`select count(*)::int as n from maintenance_windows where ended_at is null`)).rows[0]?.n);
    if (open) return stopBeforeApply("authorization", "a recovery is already in progress; S ends it first");
    ok("authorization", `S names the target, sdd ${target}`);
  } catch (e) { return stopBeforeApply("authorization", `failed (${code(e) || "unexpected"})`); }

  // backup, then the flag, then proof that nothing was written in between
  try {
    const applied = await withClient(readAppliedMigrations);
    backup = await withClient((c) => takeBackup(c, { dir: backupDir, migration: applied.length ? applied[applied.length - 1].version : "none" }));
    ok("backup", `${backup.tables} tables, ${backup.rows} rows, manifest sha256 ${backup.manifestSha256}, read back`);
  } catch (e) { return stopBeforeApply("backup", e instanceof BackupError ? e.message : `failed (${code(e) || "unexpected"})`); }
  try { await flag(true); ok("recovery flag on", "writes refused from now on"); }
  catch (e) { return stopBeforeApply("recovery flag on", `failed (${code(e) || "unexpected"})`); }
  try {
    const now = await withClient(fingerprint);
    const changed = changedTables(backup.fingerprint, now);
    if (changed.length) return stopBeforeApply("no writes since the backup", `written between the backup and the flag: ${changed.join(", ")}; run the upgrade again`);
    ok("no writes since the backup", "every table equal to the backup's");
  } catch (e) { return stopBeforeApply("no writes since the backup", `failed (${code(e) || "unexpected"})`); }

  // apply
  try {
    steps.push(...await applyRelease({ release, values, connect, runCli, log, ambient, firstOwner: false }));
  } catch (e) {
    if (!(e instanceof ApplyError)) throw e;
    steps.push(...(e.steps ?? []));
    if (!e.written) return stopBeforeApply("apply", "stopped before the push");
    return stopAfterApply("upgrade failed after the push started; the database may have been changed");
  }

  // verify, then deploy only onto a verified database
  try { checks.push(...await withClient((c) => readOnly(c, (db) => verifyDatabase(db, { migrations: release.migrations, catalog, firstOwnerEmail: values.FIRST_OWNER_EMAIL, firstOwnerRequired: false })))); }
  catch (e) { checks.push({ name: "database", ok: false, detail: `the database checks did not complete${code(e) ? ` (${code(e)})` : ""}` }); }
  checks.push(await verifySignIn(values, fetch));
  if (!checks.every((c) => c.ok)) return stopAfterApply("upgrade failed verify after apply; the new application was not deployed");
  try {
    const d = await deployBuild({ files: release.files, links: release.links, values, runVercel, ambient, log });
    ok("deploy", `deployed to production (${d.url})`);
  } catch (e) {
    if (!(e instanceof DeployError)) throw e;
    failed("deploy", e.message);
    return stopAfterApply("upgrade failed to deploy; the database is upgraded, the old application keeps serving read-only");
  }

  // the flag off: the new application serves, writes resume
  try { await flag(false); ok("recovery flag off", "writes resume"); }
  catch (e) {
    failed("recovery flag off", `could not clear it (${code(e) || "failed"}); S clears it in the GUI`);
    return { steps, checks, outcome: "upgraded and deployed; the recovery flag is still on (S clears it in the GUI)", flagOn, restore: null, backup };
  }
  return { steps, checks, outcome: "upgraded", flagOn, restore: null, backup };
}

/**
 * Restore an upgrade's backup onto a new, empty database: the release it was taken from is applied without the first-owner
 * step, then the backup is loaded and the installation verified. Returns {steps, checks, outcome}.
 */
export async function restore({ release, values, catalog, connect, runCli, backupDir, manifestSha256, log = () => {}, ambient = process.env }) {
  const ca = (await import("node:fs")).readFileSync(values.SDD_DATABASE_CA_FILE, "utf8");
  const withClient = async (fn) => {
    const c = await connect(values.SDD_DATABASE_URL, { ca });
    try { await c.connect(); return await fn(c); } finally { await c.end?.().catch(() => {}); }
  };
  const steps = [], checks = [];
  try { steps.push(...await applyRelease({ release, values, connect, runCli, log, ambient, firstOwner: false })); }
  catch (e) {
    if (!(e instanceof ApplyError)) throw e;
    steps.push(...(e.steps ?? []));
    return { steps, checks, outcome: "restore failed while applying the release's migrations" };
  }
  try {
    const r = await withClient((c) => restoreExport({ source: dirSource(backupDir), db: c, log, manifestSha256 }));
    steps.push({ step: "load backup", result: "ok", detail: `${r.order.length} tables loaded and checked, manifest sha256 ${r.manifestSha256}`, at: at() });
  } catch (e) {
    steps.push({ step: "load backup", result: "failed", detail: String(e?.name === "RestoreRefused" ? e.message : `failed (${code(e) || "unexpected"})`), at: at() });
    return { steps, checks, outcome: "restore failed while loading the backup" };
  }
  try { checks.push(...await withClient((c) => readOnly(c, (db) => verifyDatabase(db, { migrations: release.migrations, catalog, firstOwnerEmail: values.FIRST_OWNER_EMAIL, firstOwnerRequired: false })))); }
  catch (e) { checks.push({ name: "database", ok: false, detail: `the database checks did not complete${code(e) ? ` (${code(e)})` : ""}` }); }
  return { steps, checks, outcome: checks.every((c) => c.ok) ? "restored" : "restore failed verify" };
}
