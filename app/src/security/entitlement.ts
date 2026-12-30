// The entitlement file and its check in the application (spec §29 REQ-ENT-01, REQ-ENT-03; ADR-018 points 1 and 3; T-ENT01-01).
// The form, the canonical bytes and the SSHSIG check are installer/entitlement.mjs's, the one implementation the installer uses too,
// as the release archive's check is installer/signature.mjs's. The signature is verified here before any store; only then is
// install_entitlement called, which checks the installation id, the key's fingerprint and the serial in the database. Every check
// fails closed: a file that is not exactly of the form is refused, and while the release holds no key no file is accepted.
// Security-sensitive (key handling): reviewed at high effort.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "@/domain/errors";
import type { EntitlementSource } from "@/domain/entitlement";
import { verifyEntitlementFile as verifyWith, type VerifiedEntitlement } from "../../installer/entitlement.mjs";

export { canonicalBytes, ENTITLEMENT_FILE_MAX_BYTES, ENTITLEMENT_FORMAT, ENTITLEMENT_NAMESPACE, EntitlementFileError, FILE_REFUSALS, keyFingerprint,
  readEntitlementFile, signedBytes, type EntitlementFile, type VerifiedEntitlement } from "../../installer/entitlement.mjs";

/** The release's entitlement key: the one `ssh-ed25519` line of installer/entitlement-signer.pub (ADR-018 point 1), held here as a
 *  value since the application's build does not read the installer's files (tests/entitlement_verify.test.ts keeps the two equal).
 *  The issuer makes the key offline, and only its public half comes here. scripts/entitlement-signer.mjs writes this value, that line
 *  and the migration that adds the fingerprint to entitlement_signers; do not change one of them by hand. While the value is null,
 *  every file is refused `no_signer`. */
export const ENTITLEMENT_SIGNER: string | null = null;

/** The file read and its signature verified with the release's key; throws EntitlementFileError (`no_signer`, `file_malformed`,
 *  `signature_invalid`). */
export const verifyEntitlementFile = (text: string, signer: string | null = ENTITLEMENT_SIGNER): VerifiedEntitlement => verifyWith(text, signer);

/** What install_entitlement answers for an accepted file. */
export type InstalledEntitlement = { status: "installed"; serial: number; installed_at: string; not_after: string; modules: string[] };

/** Stores a file that verifyEntitlementFile accepted (install_entitlement, the service role's; ADR-018 point 3). The database checks
 *  the installation id, the fingerprint and the serial; a refusal throws its DomainError (`[entitlement:<code>]`), and the current file
 *  stays. */
export async function installEntitlement(db: SupabaseClient, verified: VerifiedEntitlement, source: EntitlementSource): Promise<InstalledEntitlement> {
  const { data, error } = await db.rpc("install_entitlement", { p_body: verified.file, p_key_fingerprint: verified.keyFingerprint, p_source: source });
  if (error) throw fromPostgres(error);
  const r = data as InstalledEntitlement | null;
  if (!r || r.status !== "installed") throw new DomainError("UNPROCESSABLE", "the entitlement file was not installed");
  return r;
}
