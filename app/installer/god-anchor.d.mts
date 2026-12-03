// Types for installer/god-anchor.mjs (T-GOD02-06), so the application and the TypeScript tests can import it.
import type { QueryDb } from "./sweep.mjs";
export type GodHead = { seq: number; entry_sha256: string };
/** What the anchor reads the store through: a listing by prefix and a read of one object's bytes (null when missing). */
export interface AnchorStore { list(prefix: string): AsyncIterable<{ path: string }>; read(path: string): Promise<Uint8Array | null> }
/** A backup passed over by the anchor, or one that cannot be held against the record: its manifest cannot be read, or records no head. */
export type PassedOver = { name: string; reason: "unreadable" | "no_head" };
/** One row of a copy of the record (a backup's god_record file, or a snapshot's rows): prev_sha256 null when the file has no such
 *  column; `text` every column of GOD_RECORD_COLUMNS as its text form, null when the copy lacks one (then it is never a verified chain). */
export type CopyRow = { seq: number; entry_sha256: string; prev_sha256: string | null; text: Record<string, string | null> | null };
/** god_record_copy_break (migration 0150): the first entry at which the rows are not a verified chain, or null. */
export type ChainBreak = (rows: Array<Record<string, string | null>>) => Promise<number | string | null>;
/** One backup of the installation in the store (listBackups), with the head its manifest records and its own copy of the record
 *  (null when it cannot be read or its digest differs; `copy_unparsed` when it reads with its digest but its rows do not parse under
 *  the manifest's columns, review round 6, F2). */
export type StoredBackup = { name: string; id: string; head: GodHead | null; restores: GodHead[] | null;
  records: { file: string; sha256: string; columns: Array<string | undefined> } | null; copy: CopyRow[] | null; copy_unparsed?: true; has_god_record: boolean; unusable?: "unreadable" | "no_head";
  /** Whether the record held the head when the export checked it (the closing rule, `god_record.held`; review round 7, L1): null when
   *  the manifest records neither (then no restore explains it; review round 8, L1). */
  held?: boolean | null;
  /** For a manifest with `held: false`, where it records the record differed (manifestHeldBreak; review round 8, L3 and L4). */
  held_break?: { seq: number; bound?: true } | null };
/** A backup prepared for the check (prepareBackups; review round 5, M1 and L-5): its copy kept only as a map seq -> entry_sha256,
 *  `chain` whether it is a verified chain ending at the head, `chain_break` the first entry that fails when it reads and is not one. */
export type PreparedBackup = Omit<StoredBackup, "copy"> & { copy: Map<number, string> | null; chain: boolean; chain_break: number | null };
export type RestoreEntry = { seq: number; entry_sha256: string; statement: string | null; subject_sha256: string | null; cites_seq: number; prev_sha256: string };
/** A restore entry's citation as its statement names it (on the database's word only). */
export type RestoreCitation = { restore_seq: number; entry_sha256: string | null; backup: string; identity: string; export_id: string; manifest_sha256: string; head: GodHead };
/** A head the record does not hold (god_record_uncontained), with the first entry at which the record is known to differ. */
export type Uncontained = GodHead & { first_bad_seq: number };
/** Backups a confirmed restore explains: made after the one it cites, their heads at or above it, not held by the record (H-A). */
export type RestoreWarning = { source: "restore"; reason: "restore_below_backup";
  restores: Array<{ restore_seq: number; backup: string; differences: Array<{ backup: string; head: GodHead; first_bad_seq: number }> }> };
/** Newer backups the anchor passed over (M1): their manifest cannot be read or records no head. */
export type BackupWarning = { source: "backup"; reason: "newest_backup_unusable"; newest_backup: string; anchor_backup: string | null; passed_over: PassedOver[] };
/** Older backups that cannot be held against the record (review round 2). */
export type UnusableWarning = { source: "backup"; reason: "backup_unusable"; backups: PassedOver[] };
/** More backups kept only because a restore entry cites them than RETENTION_PINNED_LIMIT (review round 3, M1). */
export type PinnedWarning = { source: "backup"; reason: "retention_pinned"; count: number; restores: Array<{ restore_seq: number; backup: string }> };
/** Backups whose own copy of the record reads but is not a verified chain from entry 1 to its head (review round 5, M-A). */
export type NotChainWarning = { source: "backup"; reason: "backup_not_chain"; backups: Array<{ name: string; first_bad_seq: number | null }> };
export type GodWarning = RestoreWarning | BackupWarning | UnusableWarning | PinnedWarning | NotChainWarning;
/** god_record_check's argument (migration 0150). */
/** A break where backups go back (review round 4, H1): the later backup's copy lacks the earlier backup's head. */
export type Regression = { seq: number; backup: string; earlier_backup: string; reason: "backup_regressed"; bound?: true };
export type CheckInput = { anchor: GodHead | null; source: "backup" | "restore" | "none"; backup: string | null; restore_break: { seq: number; reason: "restore_unconfirmed" } | null;
  backup_break?: { seq: number; backup: string; bound?: true } | Regression; warnings?: GodWarning[]; pre_0150_backups?: number };
/** god_record_check's answer: the warnings echoed; `break_backup` names the backup the record does not hold on that break. */
export type CheckResult = { head: GodHead; anchor: GodHead | null; anchor_source: CheckInput["source"]; backup: string | null; ok: boolean;
  first_bad_seq: number | null; reason: "chain" | "restore_unconfirmed" | "backup_not_contained" | "backup_regressed" | null; break_backup?: string;
  /** On backup_regressed: the earlier backup whose head the later backup (`break_backup`) does not hold. */
  break_earlier_backup?: string;
  /** Set when the broken backup's own copy of the record could not be read: the first bad entry is at or before this one. */
  first_bad_seq_bound?: number; warnings?: GodWarning[]; pre_0150_backups?: number };
export declare const ZERO_SHA256: string;
export declare const BACKUP_NAME: RegExp;
export declare const RESTORE_STATEMENT: RegExp;
export declare function supabaseIdentity(url: string): string;
export declare function exportIdTime(id: string): number;
export declare function snapshotGodHead(snap: { tables: Array<{ name: string; columns: Array<{ name: string }>; rows: Array<Array<string | null>> }> }): GodHead | null;
export declare function manifestHead(manifest: unknown): GodHead | null;
export declare function manifestRestores(manifest: unknown): GodHead[] | null;
export declare function snapshotGodRecord(snap: { tables: Array<{ name: string; columns: Array<{ name: string }>; rows: Array<Array<string | null>> }> }): { head: GodHead; restores: GodHead[] } | { head: null };
export declare function snapshotGodRestores(snap: { tables: Array<{ name: string; columns: Array<{ name: string }>; rows: Array<Array<string | null>> }> }): GodHead[] | null;
export declare const READ_CONCURRENCY: number;
export declare const RETENTION_PINNED_LIMIT: number;
export declare const RETAIN_HALF_HOURLY: number;
export declare const RETAIN_DAILY: number;
export declare const PARTIAL_GRACE_MS: number;
export type RetainOptions = { halfHourly?: number; daily?: number; partialGraceMs?: number };
export declare function planRetention(dirs: Array<{ id: string; complete: boolean }>, nowMs: number, o?: RetainOptions, pinned?: Iterable<string>): { keep: string[]; remove: string[]; partial: string[] };
export declare function retentionPinnedWarning(backups: Array<Pick<StoredBackup, "id">>, restores: RestoreEntry[], identity: string, nowMs: number, retain?: RetainOptions): PinnedWarning | null;
export declare function snapshotGodEntries(snap: { tables: Array<{ name: string; columns: Array<{ name: string }>; rows: Array<Array<string | null>> }> }): Map<number, string | null> | null;
export declare function copyHoldsHead(map: Map<number, string | null>, h: GodHead): boolean;
export declare const GOD_RECORD_COLUMNS: string[];
export declare function copyRows(columns: Array<string | undefined>, rows: unknown[]): CopyRow[] | null;
export declare function copyChainBreak(copy: CopyRow[] | null, head: GodHead | null, chainBreak: ChainBreak): Promise<number | null>;
export declare function copyIsChain(copy: CopyRow[] | null, head: GodHead | null, chainBreak: ChainBreak): Promise<boolean>;
export declare function prepareBackups(backups: Array<StoredBackup | PreparedBackup>, chainBreak: ChainBreak): Promise<PreparedBackup[]>;
export declare function lowestBreak<T extends { seq: number; bound?: true }>(xs: T[]): T | null;
export declare function backupRegression(headed: Array<Pick<PreparedBackup, "name" | "id" | "copy" | "chain" | "restores" | "held"> & { head: GodHead }>, confirmed: Array<{ restore_seq: number; entry_sha256: string | null; backup: string }>, identity: string): Regression | null;
export declare function backupFromManifest(store: Pick<AnchorStore, "read">, identity: string, id: string, manifest: unknown): Promise<StoredBackup>;
/** With `chainBreak`, the backup prepared as prepareBackups prepares it, in the same read (review round 6, F5). */
export declare function backupFromManifest(store: Pick<AnchorStore, "read">, identity: string, id: string, manifest: unknown, chainBreak: ChainBreak): Promise<PreparedBackup>;
export declare function confirmRestore(store: Pick<AnchorStore, "read">, r: RestoreEntry): Promise<{ restore_seq: number; entry_sha256: string | null; backup: string; head: GodHead } | null>;
export declare function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]>;
export declare function listBackups(store: AnchorStore, identity: string): Promise<StoredBackup[]>;
/** With `chainBreak`, each backup prepared in the worker that reads it (review round 6, F5): full rows held for at most
 *  READ_CONCURRENCY copies at a time. */
export declare function listBackups(store: AnchorStore, identity: string, chainBreak: ChainBreak): Promise<PreparedBackup[]>;
export declare function restoreCitation(r: Pick<RestoreEntry, "seq" | "statement"> & { entry_sha256?: string }): RestoreCitation | null;
export declare function restoreExplains(c: { restore_seq: number; entry_sha256: string | null; backup: string }, identity: string, b: { id: string; head: GodHead | null; restores: GodHead[] | null; copy: Map<number, string> | null; chain: boolean; held?: boolean | null }): boolean;
/** Whether the record held the manifest's head when its export checked it (`god_record.held`; review round 7, L1), null when it records neither. */
export declare function manifestHeld(manifest: unknown): boolean | null;
/** For a manifest with `held: false`: its recorded first_bad_seq (a bound when first_bad_seq_bound is true), else a bound at its head's seq; null otherwise (review round 8, L3 and L4). */
export declare function manifestHeldBreak(manifest: unknown): { seq: number; bound?: true } | null;
export declare function godCheckInput(a: { store: AnchorStore | null; identity: string | null; backups: Array<StoredBackup | PreparedBackup>; restores: RestoreEntry[];
  uncontained: (heads: GodHead[]) => Promise<Uncontained[]>; firstDifference: (entries: GodHead[]) => Promise<number | null>; chainBreak: ChainBreak; nowMs?: number; retain?: RetainOptions }): Promise<CheckInput>;
export declare function warningText(w: GodWarning, anchor: GodHead | null): string;
export declare function blobStore(token: string): Promise<AnchorStore>;
export declare function checkGodRecord(db: QueryDb, o: { store: AnchorStore | null; identity: string | null; nowMs?: number; retain?: RetainOptions }): Promise<CheckResult>;
