// Types for installer/restore-export.mjs (the restore of a logical export, T-PLAN02-06; carried by the installer, T-DIST01-06).
export declare const EXPORT_FORMAT: string;
export declare const MIGRATION_SEEDED: Record<string, number>;
export declare const MIGRATION_DECLARED: readonly string[];
export declare const CORE_WRITER: string;
export declare class RestoreRefused extends Error {}
export type ExportSource = { read(rel: string): Promise<Uint8Array | null> };
export type QueryDb = { query(sql: string, params?: unknown[]): Promise<{ rows: any[] }> };   // eslint-disable-line @typescript-eslint/no-explicit-any -- pg and PGlite rows
export type RestoreTimings = { verify_ms: number; target_check_ms: number; load_ms: number; check_ms: number; total_ms: number;
  tables: Record<string, { rows: number; ms: number }> };
export declare function renderRows(rows: Array<Array<string | null>>): Uint8Array;
export declare function verifyExport(source: ExportSource, o?: { manifestSha256?: string }): Promise<{ manifest: unknown; manifestSha256: string; rows: Map<string, Array<Array<string | null>>> }>;
export declare function dependencyOrder(tables: string[], fks: Array<{ child: string; parent: string }>): string[];
export declare function restoreExport(o: { source: ExportSource; db: QueryDb; log?: (line: string) => void; manifestSha256?: string; clock?: () => number }):
  Promise<{ exportId: string; manifestSha256: string; order: string[]; timings: RestoreTimings; /** the GOD record's restore entry (T-GOD02-06), null when none was appended */ restoreEntry: number | null }>;
export declare function pickExport(ids: string[], before: string | undefined): string;
export declare function dirSource(dir: string): ExportSource;
export declare function main(argv: string[]): Promise<void>;
export declare function excludedTables(db: QueryDb): Promise<string[]>;
