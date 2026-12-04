// Types for installer/backup.mjs (T-DIST01-06), so TypeScript tests can import it.
import type { QueryDb } from "./sweep.mjs";
export declare const EXPORT_FORMAT: string;
export declare class BackupError extends Error {}
export declare const renderRows: (rows: Array<Array<string | null>>) => Uint8Array;
export declare const columnsDigest: (tables: Array<{ name: string; columns: Array<{ name: string; type: string }> }>) => string;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the export_snapshot() value and the manifest, as src/domain/export.ts types them
export declare function buildBackup(snap: any, meta: { identity: string; exportId: string; startedAt: string; migration: string; store?: string; sourceIdentity?: string | null }): { files: Array<{ path: string; bytes: Uint8Array }>; manifest: any; manifestBytes: Uint8Array };
export declare function fingerprint(db: QueryDb): Promise<Record<string, [string, string]>>;
export declare const changedTables: (a: Record<string, unknown>, b: Record<string, unknown>) => string[];
export declare function takeBackup(db: QueryDb, o: { dir: string; migration: string; now?: Date; sourceIdentity?: string | null }): Promise<{ manifestSha256: string; fingerprint: Record<string, [string, string]>; tables: number; rows: number; migration: string }>;
