// Installer upgrade and restore (T-DIST01-06; ADR-009 Decision 3; REQ-DIST-06; AC-DIST-04, plan §6 DIST-04).
// upgrade, in this order: the operator, an S, names the target release (authorization, recorded in the report) → the
// backup, verified readable → the recovery flag on (DEC-126: writes refused) → proof that no write landed between the
// backup and the flag → the stored files the backup's tables name, downloaded under the flag (reads stay allowed) → apply (migration list, dry run, push, migration list: installer/apply.mjs) → verify → deploy the
// new application build → the flag off → upgrade-report.json. A failure before apply clears the flag and changes nothing.
// A failure after apply (the push started, verify failed or the deploy failed) leaves the flag on and the old application
// serving read-only, prints the restore procedure and stops: the new application is never deployed over a failed check.
// restore brings a database back to an upgrade's backup: onto a new, empty project, the release it was taken from is
// applied (its migrations, no first-owner step: the backup carries the settings row), then the backup is loaded
// (installer/restore-export.mjs) and verified. Forward-only: no down-migrations.
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ApplyError, applyRelease, readAppliedMigrations } from "./apply.mjs";
import { backupFiles, findFile, recreateAccounts, referencedFiles, restoredPeople, restoreFiles, saveFiles, signInTablesAllowed } from "./accounts-files.mjs";
import { BackupError, changedTables, fingerprint, takeBackup } from "./backup.mjs";
import { DeployError, deployBuild, deployedDetail, notServing } from "./deploy.mjs";
import { releaseName } from "./preflight.mjs";
import { blobStore, installationIdentity, targetIdentity } from "./god-anchor.mjs";
import { dirSource, replicaRoleAllowed, restoreExport, verifyExport } from "./restore-export.mjs";
import { installationIdOf, installVerified, makeInstallation, refusalText } from "./entitlement.mjs";
import { readOnly, verifyDatabase, verifySignIn } from "./verify.mjs";
import { refusal } from "./refusals.mjs";

export class UpgradeError extends Error {
  constructor(message) { super(message); this.name = "UpgradeError"; }
}

const at = () => new Date().toISOString();
const code = (e) => [/^(ERR_[A-Z_]{1,40})\b/.exec(String(e?.message ?? ""))?.[1], typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : null].filter(Boolean).join(", ");

/**
 * The restore procedure printed when an upgrade fails after the database changed. `backup` is {dir, manifestSha256,
 * migration} of this attempt, or null when the attempt resumed an earlier one (whose report names its backup).
 */
export function restoreProcedure({ backup, target, runId, deployOnly = false }) {
  const objects = backup?.unreadable?.length ? ` --objects <a copy of the Blob store's objects/ folder>` : "";
  const b = backup ?? { dir: "<the first attempt's backup directory>", manifestSha256: "<its manifest SHA-256, in the first attempt's report (if that is lost: shasum -a 256 / sha256sum <the first attempt's backup directory>/manifest.json)>", migration: "<its migration, in that report>" };
  return [
    "The database was changed and the recovery flag stays on: writes are refused, the application serves read-only.",
    ...(deployOnly ? [
      `If verify or the deploy failed: fix its cause and run the same upgrade again with --resume ${runId} (and --target ${target}) and a new`,
      "--report path. It resumes under this run's open flag (no new backup): it verifies, deploys and clears the flag. To go back instead, restore:",
    ] : ["To bring the database back to the backup taken before this upgrade:"]),
    "  1. Create a new, empty Supabase project.",
    "  2. Point the hosting project at it (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY in its",
    "     environment settings) and write a configuration file naming it.",
    `  3. node installer/cli.mjs restore --archive <the release archive whose newest migration is ${b.migration}> --signature <its .sig>`,
    `       --backup ${b.dir} --manifest-sha256 ${b.manifestSha256}${objects} --config <that file> --operator <your name>`,
    `     with this installer (sdd ${target}'s, which has restore): it applies that older release, loads the backup, re-creates`,
    "     the sign-in accounts, uploads the stored files from the backup's objects/, verifies, and deploys that older release's",
    "     application. Right after the load it writes a pending receipt file beside the backup directory and prints it; with",
    "     BLOB_READ_WRITE_TOKEN in the environment it writes the GOD record's restore receipt at once, else keep that file and run",
    "     node installer/restore-export.mjs --target \"<the new project's session-pooler URL>\" --receipt <that file> with the token (the operator guide).",
    ...(objects ? [`     --objects supplies the ${backup.unreadable.length} stored files storage did not give back (listed in ${b.dir}/objects-unreadable.txt);`,
      "     a file the mirror lacks too is accepted as lost only with --accept-missing <the count the restore names>."]
      : backup ? [] : ["     If that backup has an objects-unreadable.txt, add --objects <a copy of the Blob store's objects/ folder>."]),
    "  4. The old project stays as it is, for the record.",
  ];
}

/**
 * Upgrade the configured installation to `release`. `operator` is an S's email (the recovery flag's actor), `backupDir`
 * a new directory for the backup. Returns {steps, checks, outcome, flagOn, restore, backup}; `restore` holds the procedure
 * lines when the database changed and the upgrade did not complete.
 */
export async function upgrade({ release, values, catalog, connect, runCli, runVercel, fetch, operator, backupDir, resume = null, log = () => {}, ambient = process.env, entitlement = null, wait }) {
  const ca = (await import("node:fs")).readFileSync(values.SDD_DATABASE_CA_FILE, "utf8");
  const withClient = async (fn) => {
    const c = await connect(values.SDD_DATABASE_URL, { ca });
    try { await c.connect(); return await fn(c); } finally { await c.end?.().catch(() => {}); }
  };
  const steps = [], checks = [];
  const ok = (step, detail) => steps.push({ step, result: "ok", detail, at: at() });
  const failed = (step, detail) => steps.push({ step, result: "failed", detail, at: at() });
  let actor, backup = null, flagOn = false, resumed = false;
  const target = releaseName(release.manifest);   // a candidate with its number, as --target names it (DEC-247)
  // each run names its window: a later run resumes only the run it names (--resume), and clears only its own window
  const runId = resume ?? randomUUID().slice(0, 8);
  const reason = `upgrade to sdd ${target}, run ${runId}`;
  // the flag is this upgrade's only when set_maintenance answers "set" (it opened the window): "unchanged" means a window S
  // opened meanwhile, which the upgrade neither adopts nor clears; and it clears only a window that is still its own. The read
  // of the open window and the clear are one transaction under the table lock set_maintenance takes (EXCLUSIVE), so S cannot end
  // this window and open their own between the two (dist01-06-review-lows)
  const flag = async (active) => withClient(async (c) => {
    if (active) {
      const r = (await c.query("select set_maintenance($1, $2, $3, $4) as r", [true, reason, actor, randomUUID()])).rows[0]?.r;
      if (r?.status !== "set") throw new UpgradeError(refusal("other_window_open"));
      flagOn = true;
      return;
    }
    await c.query("begin");
    try {
      await c.query("lock table maintenance_windows in exclusive mode");
      const open = (await c.query("select reason from maintenance_windows where ended_at is null")).rows;
      // none open: S ended it already, writes resume, nothing to clear. A window S opened after ending this upgrade's (an
      // incident, say) is theirs: left open, never ended for them
      if (open.length && open[0].reason !== reason) throw new UpgradeError(refusal("window_not_own"));
      if (open.length) {
        const r = (await c.query("select set_maintenance($1, $2, $3, $4) as r", [false, null, actor, randomUUID()])).rows[0]?.r;
        if (!["cleared", "unchanged"].includes(r?.status)) throw new UpgradeError(refusal("window_not_cleared"));
      }
      await c.query("commit");
    } catch (e) {
      await c.query("rollback").catch(() => {});
      throw e;
    }
    flagOn = false;
  });
  // why the flag did not clear: the UpgradeError says so itself (S's own window is not S's to "clear" for this upgrade)
  const flagOffFailed = (e) => failed("recovery flag off", e instanceof UpgradeError ? e.message : `could not clear it (${code(e) || "failed"}); S clears it in the GUI`);
  const stopBeforeApply = async (step, detail, outcome = "upgrade failed before apply; nothing was changed") => {
    failed(step, detail);
    if (flagOn) {
      try { await flag(false); ok("recovery flag off", "cleared: nothing was changed"); }
      catch (e) { flagOffFailed(e); }
    }
    return { steps, checks, outcome, flagOn, restore: null, backup, runId };
  };
  const stopAfterApply = (outcome, deployOnly = false) => ({ steps, checks, outcome, flagOn: true, backup, runId,
    restore: restoreProcedure({ backup: backup && { dir: backupDir, manifestSha256: backup.manifestSha256, migration: backup.migration, unreadable: backup.unreadable }, target, runId, deployOnly }) });

  // authorization: an S names the target (the cli has checked the named version equals the release's)
  try {
    // is_org_admin: the database's own test of a current S (the one set_maintenance applies)
    actor = await withClient(async (c) => (await c.query(`select u.id from users u where lower(u.email) = lower($1) and is_org_admin(u.id)`, [operator])).rows[0]?.id);
    if (!actor) return stopBeforeApply("authorization", "the operator is not an organization admin (S) of this installation");
    const open = await withClient(async (c) => (await c.query(`select reason from maintenance_windows where ended_at is null`)).rows);
    if (resume) {
      // resuming is deliberate and checked: the open window is the named run's, and that run applied the whole release
      // (its deploy or a later step failed); anything else is not resumed, and nothing is touched
      if (!open.length || open[0].reason !== reason) return stopBeforeApply("authorization", `no open recovery window of run ${runId} of this upgrade; nothing to resume`, "resume refused; nothing was changed by this run");
      const applied = await withClient(readAppliedMigrations);
      const atRelease = applied.length === release.migrations.length && applied.every((a, i) => a.version === release.migrations[i].version && a.name === release.migrations[i].name);
      // the database may be half-migrated by that run, or that run stopped before apply: this run changed nothing, and that
      // run's window stays open; the refusal names both ways on (sm-mediums-c-review-lows 4)
      if (!atRelease) return stopBeforeApply("authorization", `run ${runId} did not finish applying sdd ${target}. If it applied part of the release, restore its backup (operator guide section 7). If it stopped before it applied anything, end its recovery window (Organization, Maintenance, End recovery) and run the upgrade again (operator guide section 6)`,
        `resume refused; nothing was changed by this run; run ${runId}'s recovery window stays open`);
      resumed = true; flagOn = true;
      ok("authorization", `S names the target, sdd ${target}; resuming run ${runId} in its open recovery window (its report names its backup)`);
    } else if (open.length) return stopBeforeApply("authorization", "a recovery is already in progress; S ends it first");
    else ok("authorization", `S names the target, sdd ${target}; run ${runId}`);
  } catch (e) { return stopBeforeApply("authorization", `failed (${code(e) || "unexpected"})`); }

  // backup, then the flag, then proof that nothing was written in between, then the stored files (skipped when resuming: the
  // database is already under the flag since the first attempt's backup). The table backup precedes the flag, which
  // export_snapshot refuses under; the file download follows the check, so the writable gap is one snapshot, not every file.
  if (!resumed) try {
    const applied = await withClient(readAppliedMigrations);
    // the backup's source_identity: this installation's, as every reader derives it (installationIdentity); recorded only when its
    // project reference can be derived (review round 1 of v0.26.4, M2), never as null
    backup = await withClient((c) => takeBackup(c, { dir: backupDir, migration: applied.length ? applied[applied.length - 1].version : "none", sourceIdentity: installationIdentity(values.NEXT_PUBLIC_SUPABASE_URL) }));
    ok("backup", `${backup.tables} tables, ${backup.rows} rows, manifest sha256 ${backup.manifestSha256}, read back`);
  } catch (e) { return stopBeforeApply("backup", e instanceof BackupError ? e.message : `failed (${code(e) || "unexpected"})`); }
  if (!resumed) {
    try { await flag(true); ok("recovery flag on", "writes refused from now on"); }
    catch (e) { return stopBeforeApply("recovery flag on", e instanceof UpgradeError ? e.message : `failed (${code(e) || "unexpected"})`); }
    try {
      const now = await withClient(fingerprint);
      const changed = changedTables(backup.fingerprint, now);
      if (changed.length) return stopBeforeApply("no writes since the backup", `written between the backup and the flag: ${changed.join(", ")}; run the upgrade again`);
      ok("no writes since the backup", "every table equal to the backup's");
    } catch (e) { return stopBeforeApply("no writes since the backup", `failed (${code(e) || "unexpected"})`); }
    // the stored files (accounts-files.mjs): the backup's tables name them, a restore uploads them from <backup>/objects
    try {
      const s = await saveFiles({ values, fetch, files: await withClient(referencedFiles), dir: join(backupDir, "objects") });
      backup.unreadable = s.unreadable;
      if (s.unreadable.length) writeFileSync(join(backupDir, "objects-unreadable.txt"), s.unreadable.join("\n") + "\n", { flag: "wx", mode: 0o600 });
      const gap = s.unreadable.length ? `; ${s.unreadable.length} not readable intact from storage (${s.unreadable.slice(0, 5).join(", ")}${s.unreadable.length > 5 ? ", …" : ""}): a restore takes them from the Blob mirror's copy with --objects` : "";
      ok("stored files", `${s.saved} stored files saved, each checked${gap}`);
    } catch (e) { return stopBeforeApply("stored files", `failed (${code(e) || "unexpected"})`); }
  }

  // apply, verify, deploy: from the push on, whatever goes wrong (an unexpected error too) keeps the flag on, prints the
  // restore procedure and leaves the old application serving
  let pushed = resumed;
  try {
    try {
      steps.push(...await applyRelease({ release, values, connect, runCli, log, ambient, firstOwner: false }));
      pushed = true;
    } catch (e) {
      if (!(e instanceof ApplyError)) throw e;
      steps.push(...(e.steps ?? []));
      if (!e.written && !resumed) return stopBeforeApply("apply", "stopped before the push");
      return stopAfterApply("upgrade failed after the push started; the database may have been changed");
    }
    try { checks.push(...await withClient((c) => readOnly(c, (db) => verifyDatabase(db, { migrations: release.migrations, catalog, firstOwnerEmail: values.FIRST_OWNER_EMAIL, firstOwnerRequired: false })))); }
    catch (e) { checks.push({ name: "database", ok: false, detail: `the database checks did not complete${code(e) ? ` (${code(e)})` : ""}` }); }
    checks.push(await verifySignIn(values, fetch));
    if (!checks.every((c) => c.ok)) return stopAfterApply("upgrade failed verify after apply; the new application was not deployed", true);
    // the upgrade that brings entitlement (REQ-ENT-06; ADR-018 point 2): the installation id the cli made at its first step, from the
    // operator's file or from a random source, now stored; an id the installation already holds is kept
    if (entitlement) {
      const id = await withClient((c) => makeInstallation(c, entitlement.id));
      ok("installation id", id === entitlement.id ? `${id} made` : `${id}, held already`);
    }
    try {
      const d = await deployBuild({ files: release.files, links: release.links, release: releaseName(release.manifest), values, runVercel, fetch, ambient, log, ...(wait ? { wait } : {}) });
      ok("deploy", deployedDetail(d));
    } catch (e) {
      failed("deploy", e instanceof DeployError ? e.message : `failed (${code(e) || "unexpected"})`);
      return stopAfterApply(e instanceof DeployError && e.state ? `upgrade ${notServing(e.state)}; the database is upgraded, the recovery flag stays on until --resume`
        : "upgrade failed to deploy; the database is upgraded, the old application keeps serving read-only", true);
    }
  } catch (e) {
    failed("upgrade", `stopped by an unexpected ${typeof e?.name === "string" && /^[A-Za-z]{1,40}$/.test(e.name) ? e.name : "error"}${code(e) ? ` (${code(e)})` : ""}`);
    // "nothing changed" only when the database says so: its migration list still ends where the backup was taken
    if (!pushed) {
      const now = await withClient(readAppliedMigrations).catch(() => null);
      if (now && backup && (now.length ? now[now.length - 1].version : "none") === backup.migration) return stopBeforeApply("apply", "stopped before the push");
    }
    return stopAfterApply("upgrade stopped by an unexpected error after apply; the database may have been changed");
  }

  // the flag off: the new application serves, writes resume
  try { await flag(false); ok("recovery flag off", "writes resume"); }
  catch (e) {
    flagOffFailed(e);
    return { steps, checks, outcome: e instanceof UpgradeError ? `upgraded and deployed; ${e.message}` : "upgraded and deployed; the recovery flag is still on (S clears it in the GUI)", flagOn, restore: null, backup, runId };
  }
  // the operator's entitlement file, verified by the cli before anything ran, installed once writes resume (install_entitlement
  // refuses under the flag); a refusal leaves the upgrade done and only the core on, and the operator runs cli.mjs entitlement FILE
  if (entitlement?.verified) {
    try {
      const r = await withClient((c) => installVerified(c, entitlement.verified, "installer"));
      ok("entitlement file", `serial ${r.serial} installed, until ${r.not_after}, naming ${r.modules.join(", ")}`);
    } catch (e) {
      failed("entitlement file", refusalText(e) ?? `failed (${code(e) || "unexpected"})`);
      return { steps, checks, outcome: "upgraded and deployed; the entitlement file was not installed, so only the core is on: run cli.mjs entitlement FILE", flagOn, restore: null, backup, runId };
    }
  } else if (entitlement) ok("entitlement file", "none: the operator chose to go on with only the core; run cli.mjs entitlement FILE once the entitlement issuer issues one");
  return { steps, checks, outcome: "upgraded", flagOn, restore: null, backup, runId };
}

/**
 * Restore an upgrade's backup onto a new, empty database: the release it was taken from is applied without the first-owner
 * step, then the backup is loaded and the installation verified. Returns {steps, checks, lost, outcome}: `lost` holds the
 * hash of every stored file accepted as lost with acceptMissing (review L-b of PR #384).
 */
export async function restore({ release, values, catalog, connect, runCli, runVercel, fetch, backupDir, manifestSha256, objectsDir = null, acceptMissing = null, log = () => {}, ambient = process.env, godStore, wait }) {
  const ca = (await import("node:fs")).readFileSync(values.SDD_DATABASE_CA_FILE, "utf8");
  const withClient = async (fn) => {
    const c = await connect(values.SDD_DATABASE_URL, { ca });
    try { await c.connect(); return await fn(c); } finally { await c.end?.().catch(() => {}); }
  };
  const steps = [], checks = [];
  let unconfirmed = null;   // the restore entry whose receipt the confirm step did not write, and its pending file (L7)
  const dirs = [objectsDir, join(backupDir, "objects")];
  let lost = new Set();
  // the new project's identity in the store, derived from its project reference (revision v0.26.4 reading 2): the GOD record's
  // receipt is written under it; refused before anything is written when it cannot be derived, or when the two URLs name two projects
  const identity = installationIdentity(values.NEXT_PUBLIC_SUPABASE_URL);
  const dbIdentity = targetIdentity(values.SDD_DATABASE_URL);
  if (!identity || (dbIdentity && dbIdentity !== identity)) {
    steps.push({ step: "check target", result: "failed", detail: !identity ? "the new project's reference cannot be derived from NEXT_PUBLIC_SUPABASE_URL (https://<ref>.supabase.co), so the GOD record's receipt has no identity to be written under"
      : "SDD_DATABASE_URL names another Supabase project than NEXT_PUBLIC_SUPABASE_URL", at: at() });
    return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore refused before anything was written" };
  }
  // the backup first, before the new project is touched: its digest, every file, and its schema (the newest migration it
  // was taken at) equal to this release's, so a wrong archive or a damaged backup uses nothing up
  try {
    const v = await verifyExport(dirSource(backupDir), { manifestSha256 });
    const want = release.migrations.length ? release.migrations[release.migrations.length - 1].version : "none";
    if (v.manifest?.schema?.migration !== want) {
      steps.push({ step: "check backup", result: "failed", detail: `the backup was taken at migration ${String(v.manifest?.schema?.migration).replace(/[^0-9a-z]/gi, "")}, this release ends at ${want}: restore it with the release it was taken from`, at: at() });
      return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore refused before anything was written" };
    }
    // every stored file the backup names must be at hand, intact, before the new project is touched (review M1 of PR #382)
    const missing = (await backupFiles(dirSource(backupDir))).filter((f) => !findFile(f, dirs));
    // --accept-missing N: the operator accepts that exactly these N files are lost (named in the step); any other count refuses
    const listed = (l) => `${l.slice(0, 20).map((f) => f.sha256).join(", ")}${l.length > 20 ? `, … (${l.length} in all)` : ""}`;
    if (acceptMissing !== null && acceptMissing !== missing.length) {   // the exact count, or nothing (review N3 of PR #382)
      steps.push({ step: "check backup", result: "failed", detail: `--accept-missing ${acceptMissing} does not match the ${missing.length} stored files not at hand${missing.length ? ` (${listed(missing)})` : ""}`, at: at() });
      return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore refused before anything was written" };
    }
    if (missing.length && acceptMissing === missing.length) {
      steps.push({ step: "stored files accepted as lost", result: "ok", detail: `${missing.length} stored files the backup names are lost by the operator's --accept-missing ${acceptMissing} (${listed(missing)})`, at: at() });
      lost = new Set(missing.map((f) => f.sha256));
    } else if (missing.length) {
      steps.push({ step: "check backup", result: "failed", detail: `${missing.length} stored files the backup names are not in ${dirs.filter(Boolean).join(" or ")} intact (${listed(missing)}); name a copy of the Blob mirror's objects/ with --objects, or accept the loss with --accept-missing ${missing.length}`, at: at() });
      return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore refused before anything was written" };
    }
    steps.push({ step: "check backup", result: "ok", detail: `manifest sha256 ${manifestSha256}, every file read back, taken at migration ${want}, ${lost.size ? `every stored file at hand but the ${lost.size} accepted as lost` : "every stored file at hand"}`, at: at() });
  } catch (e) {
    steps.push({ step: "check backup", result: "failed", detail: e?.name === "RestoreRefused" ? e.message : `failed (${code(e) || "unexpected"})`, at: at() });
    return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore refused before anything was written" };
  }
  // the load sets session_replication_role, and the sign-in accounts need a change of the auth tables; a role that may not is refused
  // before the migrations use up the new project (N-3)
  try {
    const no = !await withClient(replicaRoleAllowed) ? "replica_role_refused" : !await withClient(signInTablesAllowed) ? "sign_in_tables_refused" : null;
    if (no) {
      steps.push({ step: "check role", result: "failed", detail: refusal(no), at: at() });
      return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore refused before anything was written" };
    }
  } catch (e) {
    steps.push({ step: "check role", result: "failed", detail: `failed (${code(e) || "unexpected"})`, at: at() });
    return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore refused before anything was written" };
  }
  try { steps.push(...await applyRelease({ release, values, connect, runCli, log, ambient, firstOwner: false })); }
  catch (e) {
    if (e instanceof ApplyError) steps.push(...(e.steps ?? []));
    else steps.push({ step: "apply", result: "failed", detail: `stopped by an unexpected error${code(e) ? ` (${code(e)})` : ""}`, at: at() });
    return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore failed while applying the release's migrations" };
  }
  try {
    // the store the confirm step writes the receipt to: the operator's BLOB_READ_WRITE_TOKEN, when set; a failed write never fails the restore
    const store = godStore !== undefined ? godStore : ambient.BLOB_READ_WRITE_TOKEN ? await blobStore(ambient.BLOB_READ_WRITE_TOKEN).catch(() => null) : null;
    const r = await withClient((c) => restoreExport({ source: dirSource(backupDir), db: c, log, manifestSha256, identity, store }));
    steps.push({ step: "load backup", result: "ok", detail: `${r.order.length} tables loaded and checked, manifest sha256 ${r.manifestSha256}`, at: at() });
    // a restore onto a new project is a new install with a new id (REQ-ENT-02): the backup's files do not verify under it
    const id = await withClient(installationIdOf);
    if (id) steps.push({ step: "installation id", result: "ok", detail: `${id}, this project's own: ask the entitlement issuer for an entitlement file for it, then run cli.mjs entitlement FILE`, at: at() });
    if (r.restoreEntry !== null && !r.confirmed) unconfirmed = { seq: r.restoreEntry, pending: r.pending ?? null };
    if (r.restoreEntry !== null)
      steps.push({ step: "GOD record receipt", result: r.confirmed ? "ok" : "failed", detail: r.confirmed ? `restore entry ${r.restoreEntry} confirmed: its receipt and manifest copy written to the store`
        : `restore entry ${r.restoreEntry} is not yet confirmed (a critical break until it is): keep the pending receipt file ${r.pending ?? "(not written: save the printed contents)"} and run node installer/restore-export.mjs --target "<the new project's session-pooler URL>" --receipt <that file> with BLOB_READ_WRITE_TOKEN`, at: at() });
  } catch (e) {
    steps.push({ step: "load backup", result: "failed", detail: String(e?.name === "RestoreRefused" ? e.message : `failed (${code(e) || "unexpected"})`), at: at() });
    return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore failed while loading the backup" };
  }
  // the sign-in accounts and the stored files the restored tables name (accounts-files.mjs); counts only, nothing personal
  try {
    const a = await recreateAccounts({ values, fetch, withClient, people: await withClient(restoredPeople) });
    steps.push({ step: "sign-in accounts", result: a.failed ? "failed" : "ok", detail: `${a.created} re-created with their ids, ${a.existing} already present (${a.kept} of these keep a password or an email identity${a.kept ? ": the restore does not change them, and they cannot take the owner role" : ""}), ${a.failed} refused by the Auth admin API${a.reasons.length ? ` (${a.reasons.join(", ")})` : ""}`, at: at() });
    const f = await restoreFiles({ values, fetch, files: (await withClient(referencedFiles)).filter((x) => !lost.has(x.sha256)), dirs });
    steps.push({ step: "stored files", result: f.missing || f.failed ? "failed" : "ok",
      detail: `${f.uploaded} uploaded, ${f.present} already present, ${f.missing} not found intact in the --objects directory or the backup's objects/, ${f.failed} refused by storage or not completed${lost.size ? `; ${lost.size} accepted as lost` : ""}`, at: at() });
    if (a.failed || f.missing || f.failed) return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore incomplete: sign-in accounts or stored files were not all restored; the application was not deployed" };
  } catch (e) {
    steps.push({ step: "sign-in accounts and stored files", result: "failed", detail: `failed (${code(e) || "unexpected"})`, at: at() });
    return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore incomplete: sign-in accounts or stored files were not all restored; the application was not deployed" };
  }
  try { checks.push(...await withClient((c) => readOnly(c, (db) => verifyDatabase(db, { migrations: release.migrations, catalog, firstOwnerEmail: values.FIRST_OWNER_EMAIL, firstOwnerRequired: false })))); }
  catch (e) { checks.push({ name: "database", ok: false, detail: `the database checks did not complete${code(e) ? ` (${code(e)})` : ""}` }); }
  checks.push(await verifySignIn(values, fetch));   // as upgrade and install check it before their deploy
  if (!checks.every((c) => c.ok)) return { steps, checks, lost: [...lost], unconfirmed, outcome: "restore failed verify; the application was not deployed" };
  // the release's own application, onto the restored database (the hosting project already points at it, step 2)
  try {
    const d = await deployBuild({ files: release.files, links: release.links, release: releaseName(release.manifest), values, runVercel, fetch, ambient, log, ...(wait ? { wait } : {}) });
    steps.push({ step: "deploy", result: "ok", detail: deployedDetail(d), at: at() });
  } catch (e) {
    steps.push({ step: "deploy", result: "failed", detail: e instanceof DeployError ? e.message : `failed (${code(e) || "unexpected"})`, at: at() });
    return { steps, checks, lost: [...lost], unconfirmed, outcome: e instanceof DeployError && e.state ? `restored and verified; ${notServing(e.state)}; nothing else to run`
      : "restored and verified; the deploy failed, deploy this release's application again" };
  }
  return { steps, checks, lost: [...lost], unconfirmed, outcome: "restored" };
}
