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
// The GOD record (T-GOD02-06; REQ-GOD-07; ADR-016 point 5; migration 0150): the chain verified from the first entry against the anchor
// outside the database (installer/god-anchor.mjs: the newest backup's head, or a confirmed restore entry's; every backup held against
// the record and against the later backups' copies), read from the Blob store when `godStore` is given (cli.mjs passes it when BLOB_READ_WRITE_TOKEN is in the environment, with the identity of
// NEXT_PUBLIC_SUPABASE_URL); without it the chain is still verified, and the answer says the newest entries' removal was not checked.
// Recorded as the check "GOD record" and as god_record: the head's and the anchor's numbers, the first entry that does not match and
// why (`first_bad_seq_bound` when the backup's own copy of the record could not be read, so the entry is only a bound), the warnings
// an operator must see (backups by name, counts; retention_pinned included, with the retention's default settings, as the nightly job
// raises it: review round 4, M2), and the count of backups made before migration 0150, which the check skips; never an entry's
// content. null on a database from before it.
import { readAppliedMigrations } from "./apply.mjs";
import { checkGodRecord, warningText } from "./god-anchor.mjs";
import { mailStatusText } from "./notices.mjs";
import { configDigest, secretFindings } from "./report.mjs";
import { verifyDatabase } from "./verify.mjs";

export const DIAGNOSTICS_FORMAT = "cyberos/sdd-diagnostics/v1";

export class DiagnosticsError extends Error {
  constructor(message) { super(`diagnostics: ${message}`); this.name = "DiagnosticsError"; }
}

/** The diagnostics object, from `db` (inside readOnly for a live database) and the release the installation runs. */
export async function diagnose(db, { manifest, migrations, catalog, values, signIn, godStore, godIdentity }) {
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
  const hasGod = (await db.query(`select to_regprocedure('public.god_record_check(jsonb)') is not null as present`)).rows[0]?.present;
  let godRecord = null;
  if (hasGod) {
    const r = await checkGodRecord(db, { store: godStore ?? null, identity: godIdentity ?? null });
    godRecord = { ok: r.ok, head_seq: r.head.seq, anchor_source: r.anchor_source, anchor_seq: r.anchor?.seq ?? null, backup: r.backup,
                  first_bad_seq: r.first_bad_seq, reason: r.reason, ...(r.break_backup ? { break_backup: r.break_backup } : {}),
                  ...(r.break_earlier_backup ? { break_earlier_backup: r.break_earlier_backup } : {}),
                  ...(r.first_bad_seq_bound !== undefined ? { first_bad_seq_bound: r.first_bad_seq_bound } : {}),
                  ...(r.pre_0150_backups ? { pre_0150_backups: r.pre_0150_backups } : {}),
                  ...(r.warnings ? { warnings: r.warnings.map((w) => w.reason === "newest_backup_unusable"
                    ? { reason: w.reason, newest_backup: w.newest_backup, anchor_backup: w.anchor_backup, passed_over: w.passed_over.length }
                    : w.reason === "backup_unusable" ? { reason: w.reason, backups: w.backups.length }
                    : w.reason === "retention_pinned" ? { reason: w.reason, count: w.count }
                    : w.reason === "backup_not_chain" ? { reason: w.reason, backups: w.backups.length }
                    : { reason: w.reason, restores: w.restores.map((x) => ({ restore_seq: x.restore_seq, backup: x.backup, differences: x.differences.length })) }) } : {}) };
    // a warning (backups that cannot be used, a restore below a later backup) is one the operator must see: the check is not passed
    checks.push({ name: "GOD record", ok: r.ok && !r.warnings, detail: !r.ok
      ? `the chain is broken ${r.first_bad_seq_bound !== undefined ? "at or before" : "at"} entry ${r.first_bad_seq} (${r.reason === "restore_unconfirmed" ? "a restore entry whose backup manifest is missing or records another head"
        : r.reason === "backup_not_contained" ? `the backup ${r.break_backup} records entries the record no longer holds, and no confirmed restore explains it`
        : r.reason === "backup_regressed" ? `the backups ${r.break_earlier_backup} and ${r.break_backup} differ ${r.first_bad_seq_bound !== undefined ? "at or before" : "at"} entry ${r.first_bad_seq}, and no confirmed restore explains it`
        : "an entry changed, removed or missing against the anchor"}); see the operator guide on the GOD record check`
      : r.warnings ? `${r.warnings.map((w) => warningText(w, r.anchor)).join("; ")}; see the operator guide on the GOD record check`
      : r.anchor ? `verified: ${r.head.seq} entries, against the ${r.anchor_source === "restore" ? "restore of the backup" : "backup"} ${r.backup} (entry ${r.anchor.seq})`
      : `verified from the first entry: ${r.head.seq} entries; ${godStore ? "no backup in the store yet" : "no backup store given (BLOB_READ_WRITE_TOKEN)"}, so the removal of the newest entries was not checked` });
  }
  return {
    format: DIAGNOSTICS_FORMAT,
    release_named: { version: manifest.version, candidate: Boolean(manifest.candidate), ...(manifest.candidate ? { candidate_number: manifest.candidate_number } : {}), schema_version: manifest.schema_version },
    installed_release: "not recorded by the installation; the migrations check compares the database with the release named",
    schema_version: applied.length ? applied[applied.length - 1].version : "none",
    configuration_digest: configDigest(values),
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
