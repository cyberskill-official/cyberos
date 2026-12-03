// Types for installer/god-anchor.mjs (T-GOD02-06), so the application and the TypeScript tests can import it.
import type { QueryDb } from "./sweep.mjs";
export type GodHead = { seq: number; entry_sha256: string };
/** What the anchor reads the store through: a listing by prefix and a read of one object's bytes (null when missing). */
export interface AnchorStore { list(prefix: string): AsyncIterable<{ path: string }>; read(path: string): Promise<Uint8Array | null> }
/** A backup passed over by the anchor: its manifest cannot be read, or records no head. */
export type PassedOver = { name: string; reason: "unreadable" | "no_head" };
/** The backup the anchor uses (head null when none records one), with the newer backups passed over, newest first. */
export type Backup = { name: string; at: number; head: GodHead | null; passed_over: PassedOver[] };
export type RestoreEntry = { seq: number; occurred_at: string; statement: string | null; subject_sha256: string | null; cites_seq: number; prev_sha256: string };
/** A confirmed restore and the backups made after the one it cites, up to the first whose head reaches the restore entry's seq. */
export type HeldRestore = { restore_seq: number; backup: string; later: Array<{ name: string; head: GodHead | null; unreadable?: true }> };
/** god_record_check's argument (migration 0150); `passed_over` and `below_backup` are read by godWarnings, not by the database. */
export type CheckInput = { anchor: GodHead | null; source: "backup" | "restore" | "none"; backup: string | null; restore_break: { seq: number; reason: "restore_unconfirmed" } | null;
  passed_over?: PassedOver[]; below_backup?: { restores: HeldRestore[] } };
/** A confirmed restore that a backup made after the one it cites contradicts (H1; on every run while that backup is in the store). */
export type RestoreWarning = { source: "restore"; reason: "restore_below_backup";
  restores: Array<{ restore_seq: number; backup: string; later_checked: number;
    differences: Array<{ backup: string; head: GodHead | null; first_bad_seq: number | null; reason: "chain" | "restore_unconfirmed" | "no_head" | "unreadable" | null }> }> };
/** Newer backups the anchor passed over (M1): their manifest cannot be read or records no head. */
export type BackupWarning = { source: "backup"; reason: "newest_backup_unusable"; newest_backup: string; anchor_backup: string | null; passed_over: PassedOver[] };
export type GodWarning = RestoreWarning | BackupWarning;
/** god_record_check's answer. */
export type CheckResult = { head: GodHead; anchor: GodHead | null; anchor_source: CheckInput["source"]; backup: string | null; ok: boolean;
  first_bad_seq: number | null; reason: "chain" | "restore_unconfirmed" | null };
export declare const ZERO_SHA256: string;
export declare const BACKUP_NAME: RegExp;
export declare const RESTORE_STATEMENT: RegExp;
export declare function supabaseIdentity(url: string): string;
export declare function exportIdTime(id: string): number;
export declare function snapshotGodHead(snap: { tables: Array<{ name: string; columns: Array<{ name: string }>; rows: Array<Array<string | null>> }> }): GodHead | null;
export declare function manifestHead(manifest: unknown): GodHead | null;
export declare function newestBackup(store: AnchorStore, identity: string): Promise<Backup | null>;
export declare function chooseAnchor(a: { store: AnchorStore | null; backup: Backup | null; restores: RestoreEntry[] }): Promise<CheckInput>;
export declare function restoreBelowBackup(input: CheckInput, check: (i: CheckInput) => Promise<CheckResult>): Promise<RestoreWarning | null>;
export declare function backupPassedOver(input: CheckInput): BackupWarning | null;
export declare function godWarnings(input: CheckInput, r: CheckResult, check: (i: CheckInput) => Promise<CheckResult>): Promise<GodWarning[]>;
export declare function warningText(w: GodWarning, anchor: GodHead | null): string;
export declare function blobStore(token: string): Promise<AnchorStore>;
export declare function checkGodRecord(db: QueryDb, o: { store: AnchorStore | null; identity: string | null }): Promise<CheckResult & { warnings?: GodWarning[] }>;
