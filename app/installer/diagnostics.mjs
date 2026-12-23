// Support diagnostics (T-DIST01-07; spec section 18 REQ-DIST-08, D-033): what an installation's operator sends to support,
// run by the operator, read-only. It prints the release the operator named (--archive) and states that the installed release
// is not recorded (the database records no release version yet: installer-release-version), so the migrations check is what
// shows whether the installation runs the named release; then the schema version, the verify checks (installer/verify.mjs,
// the first owner not required: the step is closed once an S exists) with the number of enabled inference profiles, and the
// configuration digest (installer/report.mjs). Never content: no record, attachment, identity, prompt or configured value;
// the text is secret-scanned before it is printed, as a report is. Nothing is sent anywhere: the operator chooses what to share.
// A pending owner recovery (REQ-DIST-15, migration 0111) is shown by its time and method only, never its email
// (owner_recovery_status); null on a database from before it.
// Email notices (T-DAY01-06; ADR-012 point 5): the state the notice job recorded (mail_status, migration 0137), never computed from
// this configuration file, which need not match hosting: "not configured", "verified at <time>" or "changed since verification (seen
// <time>)"; null on a database from before it. Never a mail setting, the digest or an address.
// The GOD record (T-GOD02-06; REQ-GOD-07; ADR-016 point 5; revision v0.26.4 readings 3 and 11): computed in application code
// (installer/god-anchor.mjs checkGodRecord) from a plain read of the record's rows and the Blob store, calling no database function for
// its answer: each entry's digest, the chain against the anchor (the newest usable backup's head, or a confirmed restore entry's, by
// entry number), every restore entry confirmed by its cited manifest and its receipt, every receipt and every backup held against the
// record and against the later backups' copies. Whether the check runs is decided by the release the operator named (--archive): it
// runs whenever that release's migrations include the GOD record's (GOD_RECORD_MIGRATION, 0146), never by asking the database for one
// of its own objects, which its owner can drop or replace (review round 1 of v0.26.4, H1); a read that fails is a failed check
// ("could not run"), never null. The store is read when `godStore` is given (cli.mjs passes it when BLOB_READ_WRITE_TOKEN is in the
// environment, with this installation's identity, installationIdentity of NEXT_PUBLIC_SUPABASE_URL); without it, or when it cannot be
// read, or when the identity cannot be derived, no backup, restore or receipt rule is reported and the chain is still verified. A store
// given that cannot be read, or whose identity cannot be derived, fails the check (store_unreadable); no store given passes it when the
// chain verifies, and the detail says no backup, restore or receipt rule was checked (reading 11 makes store_unreadable critical for
// the nightly job, which always has the store).
// Recorded as the check "GOD record" and as god_record: the head's and the anchor's numbers, the first entry that does not match and
// why (`first_bad_seq_bound` when the entry is only a bound), the warnings an operator must see (backups by name, counts;
// retention_pinned included, with the retention's default settings, as the nightly job raises it), and the count of backups made
// before migration 0149, which the check skips; never an entry's content. null only when the release named has no GOD record.
// The operator's upgrade report (T-DIST01-13; revision v0.36, DEC-544): with --upgrade-report, the diagnostics print the outcome of the
// report word for word with its finished_at. They say whether the report is still the last known change, or name each condition that
// fails (reportConditions). They never say which application serves now: they do not read the hosting, and a promotion or a rollback by
// hand leaves no trace in the database.
import { readAppliedMigrations } from "./apply.mjs";
import { breakText, checkGodRecord, warningText } from "./god-anchor.mjs";
import { mailStatusText } from "./notices.mjs";
import { releaseName } from "./preflight.mjs";
import { REPORT_FORMAT, configDigest, secretFindings } from "./report.mjs";
import { verifyDatabase } from "./verify.mjs";

export const DIAGNOSTICS_FORMAT = "cyberos/sdd-diagnostics/v1";
/** The migration that creates the GOD record (0146_god_record.sql): a release whose migrations include it, or a later one, has the record. */
export const GOD_RECORD_MIGRATION = "0146";
/** Whether a release's migrations ({version}) include the GOD record's: decided from the release named, never from the database. */
export const releaseHasGodRecord = (migrations) => (migrations ?? []).some((m) => /^\d+$/.test(m?.version ?? "") && Number(m.version) >= Number(GOD_RECORD_MIGRATION));

export class DiagnosticsError extends Error {
  constructor(message) { super(`diagnostics: ${message}`); this.name = "DiagnosticsError"; }
}

/** What the diagnostics say about the application that serves, with a report and without one. */
export const SERVING_APPLICATION = "not known: diagnostics cannot see which application the hosting serves now";

/** The upgrade report in `text`; throws DiagnosticsError with the reason when it is not an upgrade report of this installer. A field
 *  that only a condition reads may be missing (a report of an older installer): that condition then fails. */
export function parseUpgradeReport(text) {
  const refuse = (why) => { throw new DiagnosticsError(`--upgrade-report is not an upgrade report of this installer: ${why}`); };
  let r;
  try { r = JSON.parse(text); } catch { refuse("the file is not JSON"); }
  if (!r || typeof r !== "object" || Array.isArray(r)) refuse("the file does not hold one JSON object");
  if (r.format !== REPORT_FORMAT) refuse(`its format is not ${REPORT_FORMAT}`);
  if (r.mode !== "upgrade") refuse("its mode is not upgrade");
  for (const f of ["outcome", "finished_at"]) if (typeof r[f] !== "string" || !r[f]) refuse(`it has no ${f}`);
  return r;
}

/** The four conditions under which a report is still the last known change (plan section 6, DIST-04), each with the sentence for its
 *  failure. `now` is what this run read: {release, schemaVersion, configurationDigest, recoveryFlagOn}. */
const reportConditions = (report, now) => [
  { ok: Boolean(report.release?.version) && releaseName(report.release) === now.release, fails: `the release of the report is not the release named (${now.release})` },
  { ok: report.schema_version === now.schemaVersion, fails: `the last migration of the database (${now.schemaVersion}) is not the schema version of the report` },
  { ok: report.configuration_digest === now.configurationDigest, fails: "the configuration digest is not the digest of the report" },
  { ok: report.recovery_flag_on === now.recoveryFlagOn, fails: `the recovery flag is ${now.recoveryFlagOn ? "on" : "off"}, not as the report left it` },
];

/** What the diagnostics print of an upgrade report. */
function upgradeReportView(report, now) {
  const failed = reportConditions(report, now).filter((c) => !c.ok).map((c) => c.fails);
  return { outcome: report.outcome, finished_at: report.finished_at, last_known_change: failed.length === 0,
    statement: failed.length === 0 ? "this report is still the last known change of the installation" : `this report is not the last known change of the installation: ${failed.join("; ")}` };
}

/** The diagnostics object, from `db` (inside readOnly for a live database) and the release the installation runs. */
export async function diagnose(db, { manifest, migrations, catalog, values, signIn, godStore, godIdentity, upgradeReport = null }) {
  const applied = await readAppliedMigrations(db);
  const checks = await verifyDatabase(db, { migrations, catalog, firstOwnerEmail: values.FIRST_OWNER_EMAIL, firstOwnerRequired: false });
  const enabled = Number((await db.query(`select count(*)::int as n from public.profiles where enabled`)).rows[0]?.n ?? 0);
  checks.push({ name: "inference profiles", ok: true, detail: enabled ? `${enabled} enabled` : "none enabled: AI is off" });
  if (signIn) checks.push(signIn);
  // provider keys whose key-encryption key version is not configured cannot be read (ADR-010 point 2, REQ-KEY-07; review M2): named by
  // slot and saved time, never a key; the operator configures the version or runs keys reset --cause kek_unavailable
  const hasKeys = (await db.query(`select to_regprocedure('public.provider_keys_status()') is not null as present`)).rows[0]?.present;
  if (hasKeys) {
    const versions = (await db.query(`select public.provider_keys_status() as s`)).rows[0]?.s ?? [];
    const configured = new Set(Object.keys(values).map((n) => /^PROVIDER_KEY_ENCRYPTION_KEY_V([1-9][0-9]*)$/.exec(n)?.[1]).filter(Boolean).map(Number));
    const unreadable = versions.filter((v) => !configured.has(v.kek_version));
    const total = versions.reduce((n, v) => n + v.rows, 0);
    // the application decrypts with the hosting store's values; the configuration file need not hold them (operator guide §9): only
    // versions this configuration names are checked, and a reset is advised only for a value that is lost (review N1)
    const checked = configured.size > 0;
    checks.push({ name: "provider keys", ok: !checked || unreadable.length === 0, detail: !total ? "none saved"
      : !checked ? `${total} saved; no key-encryption key in this configuration, so their versions are not checked here`
      : unreadable.length === 0 ? `${total} saved, every key-encryption key version configured`
      : `${unreadable.reduce((n, v) => n + v.rows, 0)} of ${total} cannot be read with this configuration: version ${unreadable.map((v) => v.kek_version).join(", ")} not configured (${unreadable.flatMap((v) => v.slots).map((x) => `${x.profile_id}/${x.owner_kind} saved ${x.saved_at}`).join("; ")}); configure it here and in the hosting store, and run keys reset --cause kek_unavailable only if that value is lost` });
  }
  const hasRecovery = (await db.query(`select to_regprocedure('public.owner_recovery_status()') is not null as present`)).rows[0]?.present;
  const ownerRecovery = hasRecovery ? (await db.query(`select public.owner_recovery_status() as s`)).rows[0]?.s ?? null : null;
  const hasMail = (await db.query(`select to_regprocedure('public.mail_status()') is not null as present`)).rows[0]?.present;
  const emailNotices = hasMail ? mailStatusText((await db.query(`select public.mail_status() as s`)).rows[0]?.s) : null;
  const schemaVersion = applied.length ? applied[applied.length - 1].version : "none";
  const configurationDigest = configDigest(values);
  const recoveryFlagOn = upgradeReport ? Number((await db.query(`select count(*)::int as n from public.maintenance_windows where ended_at is null`)).rows[0]?.n ?? 0) > 0 : null;
  let godRecord = null;
  let r = null;
  if (releaseHasGodRecord(migrations)) {
    try { r = await checkGodRecord(db, { store: godStore ?? null, identity: godIdentity ?? null }); }
    catch (e) {
      // the plain read failed (the record dropped, a row that does not read, a refused select): the check did not run, which fails it;
      // a database error is named by its code only, never by a message that could carry a value
      const pg = typeof e?.code === "string" && /^[0-9A-Z]{5}$/.test(e.code) ? e.code : null;
      const why = pg ? `the database answered ${pg}` : (e instanceof Error ? e.message : String(e)).slice(0, 300);
      godRecord = { ok: false, could_not_run: why };
      checks.push({ name: "GOD record", ok: false, detail: `the check could not run (${why}): the record's rows could not be read; see the operator guide on the GOD record check` });
    }
  }
  if (r) {
    godRecord = { ok: r.ok, head_seq: r.head.seq, anchor_source: r.anchor_source, anchor_seq: r.anchor?.seq ?? null, backup: r.backup,
                  first_bad_seq: r.first_bad_seq, reason: r.reason, ...(r.break_backup ? { break_backup: r.break_backup } : {}),
                  ...(r.break_earlier_backup ? { break_earlier_backup: r.break_earlier_backup } : {}),
                  ...(r.first_bad_seq_bound !== undefined ? { first_bad_seq_bound: r.first_bad_seq_bound } : {}),
                  ...(r.pre_0149_backups ? { pre_0149_backups: r.pre_0149_backups } : {}),
                  ...(r.store_unreadable ? { store_unreadable: r.store_unreadable } : {}),
                  ...(r.warnings ? { warnings: r.warnings.map((w) => w.reason === "newest_backup_unusable"
                    ? { reason: w.reason, newest_backup: w.newest_backup, anchor_backup: w.anchor_backup, passed_over: w.passed_over.length }
                    : w.reason === "backup_unusable" ? { reason: w.reason, backups: w.backups.length }
                    : w.reason === "retention_pinned" ? { reason: w.reason, count: w.count }
                    : w.reason === "backup_not_chain" ? { reason: w.reason, backups: w.backups.length }
                    : w.reason === "restore_receipt_superseded" ? { reason: w.reason, receipts: w.receipts.length }
                    : w.reason === "anchor_missing" ? { reason: w.reason, head_seq: w.head_seq }
                    : { reason: w.reason, restores: w.restores.map((x) => ({ restore_seq: x.restore_seq, backup: x.backup, differences: x.differences.length })) }) } : {}) };
    // a warning, or a store given that could not be read, is one the operator must see: the check is not passed
    const at = r.first_bad_seq_bound !== undefined ? "at or before" : "at";
    const unread = Boolean(r.store_unreadable && godStore);
    const passed = r.ok && !r.warnings && !unread;
    checks.push({ name: "GOD record", ok: passed, detail: [
      !r.ok ? `the chain is broken ${at} entry ${r.first_bad_seq} (${breakText(r)})` : null,
      unread ? `the backup store was not read (${r.store_unreadable}), so no backup, restore or receipt rule was checked${r.ok ? `; the chain verifies from the first entry: ${r.head.seq} entries, with no anchor` : ""}` : null,
      r.warnings ? r.warnings.map((w) => warningText(w, r.anchor)).join("; ") : null,
      passed ? (r.anchor ? `verified: ${r.head.seq} entries, against the ${r.anchor_source === "restore" ? "restore of the backup" : "backup"} ${r.backup} (entry ${r.anchor.seq})`
        : godStore ? `verified from the first entry: ${r.head.seq} entries; no backup in the store yet, so the removal of the newest entries was not checked`
        : `verified from the first entry: ${r.head.seq} entries; no backup store given (BLOB_READ_WRITE_TOKEN), so no backup, restore or receipt rule was checked`) : null,
    ].filter(Boolean).join("; ") + (passed ? "" : "; see the operator guide on the GOD record check") });
  }
  return {
    format: DIAGNOSTICS_FORMAT,
    release_named: { version: manifest.version, candidate: Boolean(manifest.candidate), ...(manifest.candidate ? { candidate_number: manifest.candidate_number } : {}), schema_version: manifest.schema_version },
    installed_release: "not recorded by the installation; the migrations check compares the database with the release named",
    schema_version: schemaVersion,
    configuration_digest: configurationDigest,
    serving_application: SERVING_APPLICATION,
    upgrade_report: upgradeReport ? upgradeReportView(upgradeReport, { release: releaseName(manifest), schemaVersion, configurationDigest, recoveryFlagOn }) : null,
    checks,
    owner_recovery: ownerRecovery,
    email_notices: emailNotices,
    god_record: godRecord,
  };
}

/** The text to print; throws DiagnosticsError, printing nothing, when it would carry a configured secret or a credential shape. */
export function diagnosticsText(diag, secrets = {}) {
  const text = JSON.stringify(diag, null, 2);
  const found = secretFindings(text, secrets);
  if (found.length) throw new DiagnosticsError(`not printed: it would carry ${[...new Set(found)].join(", ")}`);
  return text;
}
