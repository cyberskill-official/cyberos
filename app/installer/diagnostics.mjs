// Support diagnostics (T-DIST01-07; spec section 18 REQ-DIST-08, D-033): what an installation's operator sends to support,
// run by the operator, read-only. It prints the release the operator named (--archive) and states that the installed release
// is not recorded (the database records no release version yet: installer-release-version), so the migrations check is what
// shows whether the installation runs the named release; then the schema version, the verify checks (installer/verify.mjs,
// the first owner not required: the step is closed once an S exists) with the number of enabled inference profiles, and the
// configuration digest (installer/report.mjs). Never content: no record, attachment, identity, prompt or configured value;
// the text is secret-scanned before it is printed, as a report is. Nothing is sent anywhere: the operator chooses what to share.
// A pending owner recovery (REQ-DIST-15, migration 0111) is shown by its time and method only, never its email
// (owner_recovery_status); null on a database from before it.
import { readAppliedMigrations } from "./apply.mjs";
import { configDigest, secretFindings } from "./report.mjs";
import { verifyDatabase } from "./verify.mjs";

export const DIAGNOSTICS_FORMAT = "cyberos/sdd-diagnostics/v1";

export class DiagnosticsError extends Error {
  constructor(message) { super(`diagnostics: ${message}`); this.name = "DiagnosticsError"; }
}

/** The diagnostics object, from `db` (inside readOnly for a live database) and the release the installation runs. */
export async function diagnose(db, { manifest, migrations, catalog, values, signIn }) {
  const applied = await readAppliedMigrations(db);
  const checks = await verifyDatabase(db, { migrations, catalog, firstOwnerEmail: values.FIRST_OWNER_EMAIL, firstOwnerRequired: false });
  const enabled = Number((await db.query(`select count(*)::int as n from public.profiles where enabled`)).rows[0]?.n ?? 0);
  checks.push({ name: "inference profiles", ok: true, detail: enabled ? `${enabled} enabled` : "none enabled: AI is off" });
  if (signIn) checks.push(signIn);
  const hasRecovery = (await db.query(`select to_regprocedure('public.owner_recovery_status()') is not null as present`)).rows[0]?.present;
  const ownerRecovery = hasRecovery ? (await db.query(`select public.owner_recovery_status() as s`)).rows[0]?.s ?? null : null;
  return {
    format: DIAGNOSTICS_FORMAT,
    release_named: { version: manifest.version, candidate: Boolean(manifest.candidate), ...(manifest.candidate ? { candidate_number: manifest.candidate_number } : {}), schema_version: manifest.schema_version },
    installed_release: "not recorded by the installation; the migrations check compares the database with the release named",
    schema_version: applied.length ? applied[applied.length - 1].version : "none",
    configuration_digest: configDigest(values),
    checks,
    owner_recovery: ownerRecovery,
  };
}

/** The text to print; throws DiagnosticsError, printing nothing, when it would carry a configured secret or a credential shape. */
export function diagnosticsText(diag, secrets = {}) {
  const text = JSON.stringify(diag, null, 2);
  const found = secretFindings(text, secrets);
  if (found.length) throw new DiagnosticsError(`not printed: it would carry ${[...new Set(found)].join(", ")}`);
  return text;
}
