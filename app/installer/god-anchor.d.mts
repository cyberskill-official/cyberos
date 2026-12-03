// Types for installer/god-anchor.mjs (T-GOD02-06), so the application and the TypeScript tests can import it.
import type { QueryDb } from "./sweep.mjs";
export type GodHead = { seq: number; entry_sha256: string };
/** What the anchor reads the store through: a listing by prefix and a read of one object's bytes (null when missing). */
export interface AnchorStore { list(prefix: string): AsyncIterable<{ path: string }>; read(path: string): Promise<Uint8Array | null> }
export type Backup = { name: string; at: number; head: GodHead | null };
export type RestoreEntry = { seq: number; occurred_at: string; statement: string | null; subject_sha256: string | null; cites_seq: number; prev_sha256: string };
/** god_record_check's argument (migration 0150). */
export type CheckInput = { anchor: GodHead | null; source: "backup" | "restore" | "none"; backup: string | null; restore_break: { seq: number; reason: "restore_unconfirmed" } | null };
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
export declare function blobStore(token: string): Promise<AnchorStore>;
export declare function checkGodRecord(db: QueryDb, o: { store: AnchorStore | null; identity: string | null }): Promise<CheckResult>;
