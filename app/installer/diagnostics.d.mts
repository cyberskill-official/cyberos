// Types for installer/diagnostics.mjs (T-DIST01-07), so TypeScript tests can import it.
import type { Manifest, Migration } from "./preflight.mjs";
import type { DeclaredEntry, QueryDb } from "./sweep.mjs";
import type { Check } from "./verify.mjs";
import type { AnchorStore } from "./god-anchor.mjs";
export declare const DIAGNOSTICS_FORMAT: string;
/** The migration that creates the GOD record: a release whose migrations include it or a later one has the record (review round 1 of v0.26.4, H1). */
export declare const GOD_RECORD_MIGRATION: string;
export declare function releaseHasGodRecord(migrations: ReadonlyArray<{ version: string }> | null | undefined): boolean;
export declare class DiagnosticsError extends Error {}
/** What the diagnostics say about the application that serves, with a report and without one (T-DIST01-13, DEC-544). */
export declare const SERVING_APPLICATION: string;
/** An upgrade report of this installer. A field that only a condition reads may be missing in a report of an older installer. */
export type UpgradeReport = { format: string; mode: "upgrade"; outcome: string; finished_at: string; schema_version?: string; configuration_digest?: string; recovery_flag_on?: boolean;
  release?: { version: string; candidate?: boolean; candidate_number?: number } };
/** Reads the text of --upgrade-report; throws DiagnosticsError with the reason when it is not an upgrade report of this installer. */
export declare function parseUpgradeReport(text: string): UpgradeReport;
export type Diagnostics = {
  format: string; release_named: { version: string; candidate: boolean; candidate_number?: number; schema_version?: string }; installed_release: string;
  schema_version: string; configuration_digest: string; checks: Check[];
  serving_application: string;
  /** What the operator's upgrade report says, its outcome word for word, and whether it is still the last known change; null when none is given. */
  upgrade_report: { outcome: string; finished_at: string; last_known_change: boolean; statement: string } | null;
  /** A pending owner recovery by its time and method, never its email; null on a database from before migration 0111. */
  owner_recovery: { pending: false } | { pending: true; method: string; started_at: string; expires_at: string } | null;
  /** The notice job's recorded state: "not configured", "verified at <time>" or "changed since verification (seen <time>)"; null before 0137. */
  email_notices: string | null;
  /** The GOD record's check (T-GOD02-06, migration 0149): numbers only; `could_not_run` when the record's rows could not be read (a
   *  failed check); null only when the release named has no GOD record (its migrations end before 0146). */
  god_record?: { ok: false; could_not_run: string } | { ok: boolean; head_seq: number; anchor_source: "backup" | "restore" | "none"; anchor_seq: number | null; backup: string | null;
    first_bad_seq: number | null; reason: "chain" | "restore_unconfirmed" | "restore_receipt_not_contained" | "backup_not_contained" | "backup_regressed" | "backup_not_held" | null; break_backup?: string;
    /** Why the store was not read (none given, or a read that failed): no backup, restore or receipt rule was checked. */
    store_unreadable?: string;
    /** On backup_regressed: the earlier backup whose head the later backup (`break_backup`) does not hold (review round 4, H1). */
    break_earlier_backup?: string;
    /** Set when the break is only a bound: the backup's own copy of the record could not be read (the entry is at or before it). */
    first_bad_seq_bound?: number;
    /** The backups made before migration 0149 (no god_record in the manifest, older than the oldest with a head), skipped. */
    pre_0149_backups?: number;
    /** Warnings the operator must see (the check is not passed): newer backups passed over, older ones that cannot be held, a restore below a later backup,
     *  and more backups kept only for a restore than the limit (retention_pinned, raised here as by the nightly job: review round 4, M2). */
    warnings?: Array<{ reason: "newest_backup_unusable"; newest_backup: string; anchor_backup: string | null; passed_over: number }
      | { reason: "backup_unusable"; backups: number }
      | { reason: "retention_pinned"; count: number }
      | { reason: "backup_not_chain"; backups: number }
      | { reason: "restore_receipt_superseded"; receipts: number }
      | { reason: "anchor_missing"; head_seq: number }
      | { reason: "restore_below_backup"; restores: Array<{ restore_seq: number; backup: string; differences: number }> }> } | null;
};
export declare function diagnose(db: QueryDb, opts: { manifest: Manifest; migrations: Migration[]; catalog: readonly DeclaredEntry[]; values: Record<string, string>; signIn?: Check;
  /** The Blob store holding the backups, and the installation's identity there (T-GOD02-06): the GOD record's anchor. */
  godStore?: AnchorStore | null; godIdentity?: string | null;
  /** The operator's upgrade report (--upgrade-report), as parseUpgradeReport gives it. */
  upgradeReport?: UpgradeReport | null }): Promise<Diagnostics>;
export declare function diagnosticsText(diag: Diagnostics, secrets?: Record<string, string | undefined>): string;
