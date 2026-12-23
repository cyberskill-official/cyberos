// Types for installer/restore-export.mjs (the restore of a logical export, T-PLAN02-06; carried by the installer, T-DIST01-06).
export declare const EXPORT_FORMAT: string;
export declare const MIGRATION_SEEDED: Record<string, number>;
export declare const MIGRATION_DECLARED: readonly string[];
export declare const INSTALLATION_OWN: readonly string[];
export declare const ENTITLEMENT_KEYS: string;
export declare const CORE_WRITER: string;
export declare class RestoreRefused extends Error {}
export type ExportSource = { read(rel: string): Promise<Uint8Array | null>; dir?: string };
import type { ReceiptFields, WritableStore } from "./god-anchor.mjs";
export type QueryDb = { query(sql: string, params?: unknown[]): Promise<{ rows: any[] }> };   // eslint-disable-line @typescript-eslint/no-explicit-any -- pg and PGlite rows
export declare function replicaRoleAllowed(db: QueryDb): Promise<boolean>;
export declare function brokenForeignKeys(db: QueryDb): Promise<string[]>;
export type RestoreTimings = { verify_ms: number; target_check_ms: number; load_ms: number; check_ms: number; total_ms: number;
  tables: Record<string, { rows: number; ms: number }> };
export declare function renderRows(rows: Array<Array<string | null>>): Uint8Array;
export declare function verifyExport(source: ExportSource, o?: { manifestSha256?: string }): Promise<{ manifest: unknown; manifestSha256: string; rows: Map<string, Array<Array<string | null>>>; manifestBytes: Uint8Array }>;
export declare function dependencyOrder(tables: string[], fks: Array<{ child: string; parent: string }>): string[];
/** `identity`: the target's identity in the store, derived from its project reference (refused before loading without it); `store`:
 *  the store the confirm step writes to (none: the receipt waits for --receipt); `pendingDir`: where the pending receipt file goes. */
export declare function restoreExport(o: { source: ExportSource; db: QueryDb; log?: (line: string) => void; manifestSha256?: string; clock?: () => number;
  identity: string | null | undefined; store?: WritableStore | null; pendingDir?: string | null; entitlementSigner?: string | null }):
  Promise<{ exportId: string; manifestSha256: string; order: string[]; timings: RestoreTimings; /** the GOD record's restore entry (T-GOD02-06), null when none was appended */ restoreEntry: number | null;
    /** the pending receipt file's path, null when none was written */ pending: string | null; /** whether the confirm step wrote the receipt */ confirmed: boolean }>;
export declare function writePending(fields: ReceiptFields, o?: { into?: string | null; beside?: string | null; log?: (line: string) => void }): Promise<string | null>;
export declare function confirmStep(o: { store: WritableStore; db: QueryDb; fields: ReceiptFields; manifestBytes: Uint8Array; pendingPath?: string | null; log?: (line: string) => void }): Promise<{ confirmed: boolean; missing: number[] }>;
export declare function confirmPending(o: { store: WritableStore; db: QueryDb; identity: string | null; pendingPath: string; dir?: string | null; log?: (line: string) => void }): Promise<{ confirmed: boolean; missing: number[] }>;
export declare function carryFrom(o: { store: WritableStore; db: QueryDb; identity: string | null; from: string; log?: (line: string) => void }): Promise<{ carried: string[]; written: Array<[string, "written" | "skipped"]> }>;
export declare function pickExport(ids: string[], before: string | undefined): string;
export declare function dirSource(dir: string): ExportSource;
export declare function main(argv: string[]): Promise<void>;
export declare function excludedTables(db: QueryDb): Promise<string[]>;
