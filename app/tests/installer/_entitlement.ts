// The entitlement in the installer's tests (T-ENT01-02): a throwaway test key in place of the release's, files signed with it,
// and the release migration's row that adds its fingerprint. Synthetic and low-entropy values only; the key is made for each run and never stored (LSN-029).
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { canonicalBytes, ENTITLEMENT_NAMESPACE, keyFingerprint } from "../../installer/entitlement.mjs";
import { makeSigner, sshsig, type Release, type Signer } from "./_release";
import type { World } from "./_world";

/** The test's entitlement key: the key the fake release's migration adds (afterMigration). */
export const ENT_KEY = makeSigner("entitlement test key");
/** The installation id the operator's file names in the upgrade tests. */
export const ENT_ID = "00000000-0000-4000-8000-0000000e0002";

/** A file for `id` naming `modules`, signed with `key` over its canonical bytes (ADR-018 point 1). */
export function entitlementText({ id = ENT_ID, modules = ["sdd", "evolve"], serial = 1, notAfter = "2999-01-01T00:00:00Z", key = ENT_KEY }:
  { id?: string; modules?: string[]; serial?: number; notAfter?: string; key?: Signer } = {}): string {
  const f = { format: "cyberos-entitlement/1", installation_id: id, modules, not_after: notAfter, serial, issued_at: "2026-12-01T00:00:00Z" };
  return JSON.stringify({ ...f, signature: sshsig(canonicalBytes(f), key, { namespace: ENTITLEMENT_NAMESPACE }) });
}
/** The file written to `dir`; returns its path. */
export function entitlementFile(dir: string, o: Parameters<typeof entitlementText>[0] = {}, name = "entitlement.json"): string {
  const p = join(dir, name); writeFileSync(p, entitlementText(o)); return p;
}

/** Whether `f` is the migration after which the release's key is final: the last one that brings a key (scripts/entitlement-signer.mjs
 *  names it `_entitlement_signer_key`), else the one that brings the entitlement. A test adds its key after it, so the test's key is
 *  the current one, also when the release holds the real key. */
const LAST_KEY = readdirSync(join(__dirname, "..", "..", "supabase", "migrations")).filter((f) => /^[0-9]{4}_entitlement(_signer_key)?\.sql$/.test(f)).sort().at(-1);
export const releaseKeyFinal = (f: string): boolean => f === LAST_KEY;

/** What the fake Supabase CLI does after it applies migration `f`: once the release's key is final, the row that a release with the
 *  test key would add. */
export async function afterMigration(db: PGlite, f: string): Promise<void> {
  if (releaseKeyFinal(f)) await db.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'test release')`, [keyFingerprint(ENT_KEY.line)]);
}

/** The upgrade's entitlement options for the release that brings it: the operator's file naming `modules` (the test key in place of
 *  the release's), written to `dir`. */
export function entitlementOptions(dir: string, w: World, modules = ["sdd", "evolve"]): string[] {
  w.io.entitlementSigner = ENT_KEY.line;
  return ["--installation-id", ENT_ID, "--entitlement", entitlementFile(dir, { modules })];
}

/** The upgrade's entitlement options (T-ENT01-02): the operator's file naming both modules, while the release brings the
 *  entitlement and the database holds no installation id yet; otherwise none. */
export async function entitlementOptionsFor(db: PGlite, r: Release, dir: string, w: World, extra: readonly string[] = []): Promise<string[]> {
  if (extra.includes("--entitlement") || ![...r.files.keys()].some((m) => /^migrations\/[0-9]{4}_entitlement\.sql$/.test(m))) return [];
  const table = (await db.query<{ ok: boolean }>(`select to_regclass('public.installation') is not null as ok`)).rows[0].ok;
  const held = table && (await db.query(`select 1 from public.installation`)).rows.length > 0;
  return held ? [] : entitlementOptions(dir, w);
}
