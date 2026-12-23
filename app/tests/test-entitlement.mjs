// The harness's entitlement (T-ENT01-01; REQ-ENT-06), shared by the vitest harness (tests/db.ts) and the local stand-in of the
// e2e smoke (e2e/support/local-supabase.mjs). The release's key stands in as a synthetic fingerprint, and one file names this
// installation, SDD and EVOLVE until 2999, so a test database starts as an installation with a file (SDD on, EVOLVE off). The
// database checks only the fingerprint, never a signature (the application verifies it first; tests/entitlement_verify.test.ts
// signs real files with a key it makes). Nothing in the application imports this file.
export const TEST_INSTALLATION = "00000000-0000-4000-8000-00000000e171";
export const TEST_SIGNER_FINGERPRINT = "e".repeat(64);

/** The body of a harness file: this installation (or the one named), the modules named (SDD and EVOLVE by default). */
export const testEntitlementBody = (a) => ({
  format: "cyberos-entitlement/1", installation_id: a.installationId ?? TEST_INSTALLATION, modules: a.modules ?? ["sdd", "evolve"],
  not_after: a.notAfter ?? "2999-01-01T00:00:00Z", serial: a.serial, issued_at: "2026-01-01T00:00:00Z", signature: "test" });

/** Makes a test database an entitled installation: the installation row, the harness key and one harness file, each only when it
 *  is missing. It writes through install_entitlement, the database's one writer of files, so every check of that function runs. */
export async function installTestEntitlement(db) {
  const has = (await db.query(`select exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'installation') as n`)).rows[0].n;
  if (!has) return;   // an earlier release's database (openLocalAt before the entitlement)
  await db.query(`insert into installation (id) select $1 where not exists (select 1 from installation)`, [TEST_INSTALLATION]);
  // the harness key is added once; a key in the history is never added again (ADR-018 point 2; revision v0.30 Q16b): when it is
  // there but another key is current, a test replaced the key outside withRollback or a database of its own, so the run stops
  const k = (await db.query(`select exists (select 1 from entitlement_signers where fingerprint = $1) as known, entitlement_signer_at(clock_timestamp()) as current`, [TEST_SIGNER_FINGERPRINT])).rows[0];
  if (!k.known) await db.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'test')`, [TEST_SIGNER_FINGERPRINT]);
  else if (k.current !== TEST_SIGNER_FINGERPRINT)
    throw new Error(`test database: the harness entitlement key is in entitlement_signers but is not the current key (current: ${k.current}). A test replaced the key outside withRollback or a database of its own; a key in the history is never added again (ADR-018 point 2). Reset the database.`);
  const ok = (await db.query(`select is_entitled('sdd') and is_entitled('evolve') as ok`)).rows[0].ok;
  if (ok) return;
  const next = (await db.query(`select coalesce(max(serial), 0)::int + 1 as n from entitlement_files where body ->> 'installation_id' = (select id::text from installation)`)).rows[0].n;
  const id = (await db.query(`select id::text as id from installation`)).rows[0].id;
  await db.query(`select install_entitlement($1::jsonb, $2, 'installer')`, [JSON.stringify(testEntitlementBody({ serial: next, installationId: id })), TEST_SIGNER_FINGERPRINT]);
}
