// Types for installer/entitlement.mjs (T-ENT01-01 and -02), so the application and TypeScript tests can import it.
export declare const ENTITLEMENT_FORMAT: "cyberos-entitlement/1";
export declare const ENTITLEMENT_NAMESPACE: string;
export declare const ENTITLEMENT_SIGNER_FILE: URL;
export declare const ENTITLEMENT_FILE_MAX_BYTES: number;
export declare const ENTITLEMENT_USAGE: string;
export type FileRefusal = "file_malformed" | "signature_invalid" | "no_signer";
export declare const FILE_REFUSALS: Readonly<Record<FileRefusal, string>>;
export declare class EntitlementFileError extends Error {
  constructor(refusal: FileRefusal, detail?: string);
  readonly refusal: FileRefusal;
}
export type EntitlementFile = {
  format: "cyberos-entitlement/1"; installation_id: string; modules: string[]; not_after: string; serial: number; issued_at: string; signature: string;
};
export type VerifiedEntitlement = { file: EntitlementFile; keyFingerprint: string };
type Query = { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
export declare function canonicalBytes(value: unknown): Buffer;
export declare function keyFingerprint(signerLine: string): string;
export declare function entitlementSigner(file?: URL | string): string | null;
export declare function readEntitlementFile(text: string): EntitlementFile;
export declare function signedBytes(file: EntitlementFile): Buffer;
export declare function verifyEntitlementFile(text: string, signer: string | null): VerifiedEntitlement;
export declare function readEntitlementPath(path: string): string;
export declare function hasEntitlement(c: Query): Promise<boolean>;
export declare function installationIdOf(c: Query): Promise<string | null>;
export declare function makeInstallation(c: Query, id?: string | null): Promise<string>;
export declare function installVerified(c: Query, verified: VerifiedEntitlement, source?: "installer" | "fetch"): Promise<{ status: "installed"; serial: number; installed_at: string; not_after: string; modules: string[] }>;
export type HeldEntitlement = {
  file: { serial: string; not_after: string; modules: string[]; key_fingerprint: string; key_current: boolean; other_installation: boolean; ended: boolean } | null;
  modules: Array<{ id: string; state: "on" | "off"; entitlement: string }>;
};
export declare const ENTITLED_MODULES: readonly string[];
export declare const REASON_TEXT: Readonly<Record<string, string>>;
export declare function heldEntitlement(c: Query): Promise<HeldEntitlement>;
export declare function heldLines(held: HeldEntitlement): string[];
export declare function replacedKeySerial(c: Query, signer: string | null): Promise<string | null>;
export declare function replacedKeyText(serial: string): string;
export declare function refusalText(e: unknown): string | null;
export declare function parseEntitlementArgs(argv: string[]): { command: "install"; file: string; config?: string } | { command: "id"; config?: string } | null;
export declare function entitlementMain(argv: string[], deps: Record<string, unknown>): Promise<number>;
