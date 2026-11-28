// Types for installer/diagnostics.mjs (T-DIST01-07), so TypeScript tests can import it.
import type { Manifest, Migration } from "./preflight.mjs";
import type { DeclaredEntry, QueryDb } from "./sweep.mjs";
import type { Check } from "./verify.mjs";
export declare const DIAGNOSTICS_FORMAT: string;
export declare class DiagnosticsError extends Error {}
export type Diagnostics = {
  format: string; release_named: { version: string; candidate: boolean; candidate_number?: number; schema_version?: string }; installed_release: string;
  schema_version: string; configuration_digest: string; checks: Check[];
  /** A pending owner recovery by its time and method, never its email; null on a database from before migration 0111. */
  owner_recovery: { pending: false } | { pending: true; method: string; started_at: string; expires_at: string } | null;
  /** The notice job's recorded state: "not configured", "verified at <time>" or "changed since verification (seen <time>)"; null before 0135. */
  email_notices: string | null;
};
export declare function diagnose(db: QueryDb, opts: { manifest: Manifest; migrations: Migration[]; catalog: readonly DeclaredEntry[]; values: Record<string, string>; signIn?: Check }): Promise<Diagnostics>;
export declare function diagnosticsText(diag: Diagnostics, secrets?: Record<string, string | undefined>): string;
