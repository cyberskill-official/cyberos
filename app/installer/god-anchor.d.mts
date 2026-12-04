// Types for installer/god-anchor.mjs (T-GOD02-06), so the application and the TypeScript tests can import it.
import type { QueryDb } from "./sweep.mjs";
export type GodHead = { seq: number; entry_sha256: string };
/** One file the store lists: its path, and its upload time when the store gives one (`uploaded_at`, or @vercel/blob's `uploadedAt`). */
export type ListedFile = { path: string; size?: number; uploaded_at?: string | number | Date | null; uploadedAt?: string | number | Date | null };
/** What the checks read the store through: a listing by prefix and a read of one object's bytes (null when missing). */
export interface AnchorStore { list(prefix: string): AsyncIterable<ListedFile>; read(path: string): Promise<Uint8Array | null> }
/** The store the restore tool writes receipts, copies and markers to: write never overwrites (it throws when the path exists). */
export interface WritableStore extends AnchorStore { write(path: string, bytes: Uint8Array, contentType?: string, overwrite?: boolean): Promise<void> }
/** A backup passed over by the anchor, or one that cannot be held against the record: its manifest cannot be read, or records no head. */
export type PassedOver = { name: string; reason: "unreadable" | "no_head" };
/** One row of the record as the checks hold it (recordRows): `text` every column of GOD_RECORD_COLUMNS as its text form. */
export type RecordRow = { seq: number; entry_sha256: string; prev_sha256: string; text: Record<string, string | null> };
/** One row of a copy of the record (a backup's god_record file, or a snapshot's rows): prev_sha256 null when the file has no such
 *  column; `text` null when the copy lacks a column (then it is never a verified chain). */
export type CopyRow = { seq: number; entry_sha256: string; prev_sha256: string | null; text: Record<string, string | null> | null };
/** One backup of the installation in the store (listBackups), its copy of the record kept only as a map seq -> entry_sha256. */
export type StoredBackup = { name: string; id: string; head: GodHead | null; restores: GodHead[] | null;
  records: { file: string; sha256: string; columns: Array<string | undefined> } | null; copy: Map<number, string> | null; copy_unparsed?: true; copy_unreadable?: true;
  has_god_record: boolean; unusable?: "unreadable" | "no_head"; chain: boolean; chain_break: number | null;
  held?: boolean | null; held_break?: { seq: number; bound?: true } | null };
export type RestoreEntry = { seq: number; entry_sha256: string; statement: string | null; subject_sha256: string | null; cites_seq: number; prev_sha256: string };
/** A restore entry's citation as its statement names it (on the database's word only). */
export type RestoreCitation = { restore_seq: number; entry_sha256: string | null; backup: string; identity: string; export_id: string; manifest_sha256: string; head: GodHead };
/** A restore entry confirmed outside the database (confirmRestore). */
export type ConfirmedRestore = { restore_seq: number; entry_sha256: string; backup: string; head: GodHead; source_identity: string | null;
  restores: GodHead[] | null; receipt_at: number | null; first_at: number | null };
/** What the store holds under god-restores/<identity>/. */
export type RestoreFiles = { receipts: Map<string, { seq: number; entry_sha256: string; path: string; at: number | null }>; copies: Set<string>; markers: Set<string> };
/** The fields a pending receipt file and a receipt carry. */
export type ReceiptFields = { seq: number; entry_sha256: string; backup: string; manifest_sha256: string; source_identity: string | null; identity: string };
export type RestoreWarning = { source: "restore"; reason: "restore_below_backup";
  restores: Array<{ restore_seq: number; backup: string; differences: Array<{ backup: string; head: GodHead; first_bad_seq: number }> }> };
export type SupersededWarning = { source: "restore"; reason: "restore_receipt_superseded"; receipts: Array<{ receipt: string; seq: number; by_restore_seq: number }> };
export type BackupWarning = { source: "backup"; reason: "newest_backup_unusable"; newest_backup: string; anchor_backup: string | null; passed_over: PassedOver[] };
export type UnusableWarning = { source: "backup"; reason: "backup_unusable"; backups: PassedOver[] };
export type PinnedWarning = { source: "backup"; reason: "retention_pinned"; count: number; restores: Array<{ restore_seq: number; backup: string }> };
export type NotChainWarning = { source: "backup"; reason: "backup_not_chain"; backups: Array<{ name: string; first_bad_seq: number | null; unreadable?: true }> };
export type AnchorMissingWarning = { source: "backup"; reason: "anchor_missing"; head_seq: number };
export type GodWarning = RestoreWarning | SupersededWarning | BackupWarning | UnusableWarning | PinnedWarning | NotChainWarning | AnchorMissingWarning;
export type BreakReason = "restore_unconfirmed" | "restore_receipt_not_contained" | "backup_not_contained" | "backup_regressed" | "backup_not_held";
export type Break = { seq: number; reason: BreakReason; backup?: string; earlier_backup?: string; receipt?: string; bound?: true };
export type Regression = { seq: number; backup: string; earlier_backup: string; reason: "backup_regressed"; bound?: true };
/** god_record_check's argument (migration 0149), and `breaks` (every break of rules (a) to (c); stripped before the database sees it). */
export type CheckInput = { anchor: GodHead | null; source: "backup" | "restore" | "none"; backup: string | null;
  restore_break: { seq: number; reason: "restore_unconfirmed" | "restore_receipt_not_contained" } | null;
  backup_break?: { seq: number; backup: string; reason: "backup_not_contained" | "backup_regressed" | "backup_not_held"; bound?: true; earlier_backup?: string };
  warnings?: GodWarning[]; pre_0149_backups?: number; store_unreadable?: string; breaks?: Break[] };
/** The check's answer (checkRecord in application code, god_record_check in the database). */
export type CheckResult = { head: GodHead; anchor: GodHead | null; anchor_source: CheckInput["source"]; backup: string | null; ok: boolean;
  first_bad_seq: number | null; reason: "chain" | BreakReason | null; break_backup?: string; break_earlier_backup?: string;
  first_bad_seq_bound?: number; warnings?: GodWarning[]; pre_0149_backups?: number; store_unreadable?: string };
export type RetainOptions = { halfHourly?: number; daily?: number; partialGraceMs?: number };
type Snap = { tables: Array<{ name: string; columns: Array<{ name: string }>; rows: Array<Array<string | null>> }> };

export declare const ZERO_SHA256: string;
export declare const IDENTITY: RegExp;
export declare const BACKUP_NAME: RegExp;
export declare const RESTORE_STATEMENT: RegExp;
export declare const RECEIPT_NAME: RegExp;
export declare const RESTORES_PREFIX: string;
export declare const PENDING_FORMAT: string;
export declare const RECEIPT_FORMAT: string;
export declare const MARKER_FORMAT: string;
export declare const NO_STORE: string;
export declare const NO_IDENTITY: string;
export declare function supabaseIdentity(url: string): string;
export declare function projectRef(url: string): string | null;
export declare function targetIdentity(url: string | null | undefined): string | null;
export declare function installationIdentity(supabaseUrl: string | null | undefined): string | null;
export declare function exportIdTime(id: string): number;
export declare const GOD_RECORD_COLUMNS: string[];
export declare const GOD_RECORD_SQL: string;
export declare const GOD_RECORD_SELECT: string;
export declare function parseTextArray(s: string): Array<string | null>;
export declare function timestamptzJson(text: string): string;
export declare function godEntryCanonical(row: Record<string, string | null>): string;
export declare function godEntrySha256(row: Record<string, string | null>): string | null;
export declare function recordRows(objects: Array<Record<string, unknown>>): RecordRow[];
export declare function verifyChain(rows: RecordRow[], anchor: GodHead | null): number | null;
export declare function recordHead(rows: RecordRow[]): GodHead;
export declare function recordMap(rows: RecordRow[]): Map<number, string>;
export declare function recordRestores(rows: RecordRow[]): RestoreEntry[];
export declare function firstDifference(record: Map<number, string | null>, copy: Map<number, string | null>): number | null;
export declare function uncontainedAt(record: Map<number, string>, head: GodHead): number;
export declare function snapshotGodHead(snap: Snap): GodHead | null;
export declare function snapshotGodRestores(snap: Snap): GodHead[] | null;
export declare function snapshotGodEntries(snap: Snap): Map<number, string | null> | null;
export declare function snapshotGodRecord(snap: Snap): { head: GodHead; restores: GodHead[] } | { head: null };
export declare function copyHoldsHead(map: Map<number, string | null>, h: GodHead): boolean;
export declare function manifestHead(manifest: unknown): GodHead | null;
export declare function manifestHeld(manifest: unknown): boolean | null;
export declare function manifestHeldBreak(manifest: unknown): { seq: number; bound?: true } | null;
export declare function manifestRestores(manifest: unknown): GodHead[] | null;
export declare function manifestSourceIdentity(manifest: unknown): string | null;
export declare const READ_CONCURRENCY: number;
export declare function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]>;
export declare function receiptPath(identity: string, seq: number, sha: string): string;
export declare function copyPath(identity: string, seq: number, sha: string): string;
export declare function markerPath(target: string, from: string): string;
export declare function pendingName(seq: number, sha: string): string;
export declare function receiptFields(x: unknown): ReceiptFields;
export declare function pendingBytes(f: ReceiptFields): Uint8Array;
export declare function receiptBytes(f: ReceiptFields): Uint8Array;
export declare function markerBytes(target: string, from: string): Uint8Array;
export declare function parsePending(text: string | Uint8Array): ReceiptFields;
export declare function parseReceipt(bytes: Uint8Array): ReceiptFields | null;
export declare function listRestoreFiles(store: AnchorStore, identity: string): Promise<RestoreFiles>;
export declare function uploadTime(store: AnchorStore, path: string): Promise<number | null>;
export declare function restoreCitation(r: Pick<RestoreEntry, "seq" | "statement"> & { entry_sha256?: string }): RestoreCitation | null;
export declare function citedManifest(store: Pick<AnchorStore, "read">, identity: string, c: RestoreCitation): Promise<{ bytes: Uint8Array; manifest: unknown } | null>;
export declare function confirmRestore(store: AnchorStore, identity: string, r: RestoreEntry, files: RestoreFiles): Promise<ConfirmedRestore | null>;
export declare function restoreExplains(c: ConfirmedRestore, identity: string, b: StoredBackup): boolean;
export declare function copyRows(columns: Array<string | undefined>, rows: unknown[]): CopyRow[] | null;
export declare function copyChainBreak(copy: CopyRow[] | null, head: GodHead | null): number | null;
export declare function backupFromManifest(store: Pick<AnchorStore, "read">, identity: string, id: string, manifest: unknown, shared?: Map<string, unknown>): Promise<StoredBackup>;
export declare function listBackups(store: AnchorStore, identity: string): Promise<StoredBackup[]>;
export declare function lowestBreak<T extends { seq: number; bound?: true }>(xs: T[]): T | null;
export declare function backupRegressions(headed: StoredBackup[], confirmed: ConfirmedRestore[], identity: string): Regression[];
export declare function backupRegression(headed: StoredBackup[], confirmed: ConfirmedRestore[], identity: string): Regression | null;
export declare function godCheckInput(a: { rows: RecordRow[]; store: AnchorStore | null; identity: string | null; nowMs?: number; retain?: RetainOptions;
  backups?: StoredBackup[] }): Promise<CheckInput>;
export declare function databaseInput(input: CheckInput): Omit<CheckInput, "breaks">;
export declare function checkRecord(rows: RecordRow[], input: CheckInput): CheckResult;
export declare const RETAIN_HALF_HOURLY: number;
export declare const RETAIN_DAILY: number;
export declare const PARTIAL_GRACE_MS: number;
export declare function planRetention(dirs: Array<{ id: string; complete: boolean }>, nowMs: number, o?: RetainOptions, pinned?: Iterable<string>): { keep: string[]; remove: string[]; partial: string[] };
export declare function citedLackingReceipt(restores: RestoreEntry[], identity: string, files: RestoreFiles): Map<string, Array<{ restore_seq: number; backup: string }>>;
export declare const RETENTION_PINNED_LIMIT: number;
export declare function pinnedOtherwise(backups: StoredBackup[], record: Map<number, string>): Set<string>;
export declare function retentionPinnedWarning(backups: Array<Pick<StoredBackup, "id">> | StoredBackup[], restores: RestoreEntry[], identity: string, nowMs: number, retain: RetainOptions | undefined, files: RestoreFiles, record?: Map<number, string> | null): PinnedWarning | null;
export declare function warningText(w: GodWarning, anchor: GodHead | null): string;
export declare function breakText(r: Pick<CheckResult, "reason" | "break_backup" | "break_earlier_backup" | "first_bad_seq" | "first_bad_seq_bound">): string;
export declare function blobStore(token: string): Promise<WritableStore>;
export declare function readRecordRows(db: QueryDb): Promise<RecordRow[]>;
export declare function checkGodRecord(db: QueryDb, o: { store: AnchorStore | null; identity: string | null; nowMs?: number; retain?: RetainOptions }): Promise<CheckResult>;
export declare function writeSame(store: WritableStore, path: string, bytes: Uint8Array): Promise<"written" | "skipped">;
export declare function sameBytes(a: Uint8Array, b: Uint8Array): boolean;
