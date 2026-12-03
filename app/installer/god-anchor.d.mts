// Types for installer/god-anchor.mjs (T-GOD02-06), so the application and the TypeScript tests can import it.
import type { QueryDb } from "./sweep.mjs";
export type GodHead = { seq: number; entry_sha256: string };
/** What the anchor reads the store through: a listing by prefix and a read of one object's bytes (null when missing). */
export interface AnchorStore { list(prefix: string): AsyncIterable<{ path: string }>; read(path: string): Promise<Uint8Array | null> }
/** A backup passed over by the anchor, or one that cannot be held against the record: its manifest cannot be read, or records no head. */
export type PassedOver = { name: string; reason: "unreadable" | "no_head" };
/** One backup of the installation in the store (listBackups), with the head its manifest records. */
export type StoredBackup = { name: string; id: string; head: GodHead | null; unusable?: "unreadable" | "no_head" };
/** The newest backup recording a head (head null when none records one), with the newer backups passed over, newest first. */
export type Backup = { name: string; at: number; head: GodHead | null; passed_over: PassedOver[] };
export type RestoreEntry = { seq: number; occurred_at: string; statement: string | null; subject_sha256: string | null; cites_seq: number; prev_sha256: string };
/** A restore entry's citation as its statement names it (on the database's word only). */
export type RestoreCitation = { restore_seq: number; backup: string; identity: string; export_id: string; manifest_sha256: string; head: GodHead };
/** A head the record does not hold (god_record_uncontained), with the first entry at which the record is known to differ. */
export type Uncontained = GodHead & { first_bad_seq: number };
/** Backups a confirmed restore explains: made after the one it cites, their heads at or above it, not held by the record (H-A). */
export type RestoreWarning = { source: "restore"; reason: "restore_below_backup";
  restores: Array<{ restore_seq: number; backup: string; differences: Array<{ backup: string; head: GodHead; first_bad_seq: number }> }> };
/** Newer backups the anchor passed over (M1): their manifest cannot be read or records no head. */
export type BackupWarning = { source: "backup"; reason: "newest_backup_unusable"; newest_backup: string; anchor_backup: string | null; passed_over: PassedOver[] };
/** Older backups that cannot be held against the record (review round 2). */
export type UnusableWarning = { source: "backup"; reason: "backup_unusable"; backups: PassedOver[] };
export type GodWarning = RestoreWarning | BackupWarning | UnusableWarning;
/** god_record_check's argument (migration 0150). */
export type CheckInput = { anchor: GodHead | null; source: "backup" | "restore" | "none"; backup: string | null; restore_break: { seq: number; reason: "restore_unconfirmed" } | null;
  backup_break?: { seq: number; backup: string }; warnings?: GodWarning[] };
/** god_record_check's answer: the warnings echoed; `break_backup` names the backup the record does not hold on that break. */
export type CheckResult = { head: GodHead; anchor: GodHead | null; anchor_source: CheckInput["source"]; backup: string | null; ok: boolean;
  first_bad_seq: number | null; reason: "chain" | "restore_unconfirmed" | "backup_not_contained" | null; break_backup?: string; warnings?: GodWarning[] };
export declare const ZERO_SHA256: string;
export declare const BACKUP_NAME: RegExp;
export declare const RESTORE_STATEMENT: RegExp;
export declare function supabaseIdentity(url: string): string;
export declare function exportIdTime(id: string): number;
export declare function snapshotGodHead(snap: { tables: Array<{ name: string; columns: Array<{ name: string }>; rows: Array<Array<string | null>> }> }): GodHead | null;
export declare function manifestHead(manifest: unknown): GodHead | null;
export declare function listBackups(store: AnchorStore, identity: string): Promise<StoredBackup[]>;
export declare function newestBackup(store: AnchorStore, identity: string): Promise<Backup | null>;
export declare function restoreCitation(r: Pick<RestoreEntry, "seq" | "statement">): RestoreCitation | null;
export declare function restoreExplains(c: { restore_seq: number; backup: string }, identity: string, b: { id: string; head: GodHead | null }): boolean;
export declare function godCheckInput(a: { store: AnchorStore | null; identity: string | null; backups: StoredBackup[]; restores: RestoreEntry[];
  uncontained: (heads: GodHead[]) => Promise<Uncontained[]> }): Promise<CheckInput>;
export declare function warningText(w: GodWarning, anchor: GodHead | null): string;
export declare function blobStore(token: string): Promise<AnchorStore>;
export declare function checkGodRecord(db: QueryDb, o: { store: AnchorStore | null; identity: string | null }): Promise<CheckResult>;
