// Types for scripts/start-schema.mjs (one start schema from all migrations, and the proof that it is equal; DEC-660).
import type { PGlite } from "@electric-sql/pglite";
export type SqlFile = { name: string; sql: string };
export type Rows = { columns: { id: string; name: string; type: string }[]; rows: unknown[][] };
export type Catalog = { rows: Map<string, Rows>; [kind: string]: Map<string, unknown> };
export declare const MIGRATIONS_DIR: string;
export declare const FRESH_EXPRESSIONS: Record<string, string>;
export declare const FIXED_DAYS: string[];
/** The lists that name the values that two builds cannot prove; the exported lists are the default. */
export type Lists = { fresh?: Record<string, string>; fixedDays?: string[] };
export declare const FRESH: Readonly<{ fresh: true }>;
export declare function readSource(path: string): SqlFile[];
export declare function buildDatabase(platform: "bare" | "hosted", files: SqlFile[]): Promise<PGlite>;
export declare function readCatalog(db: PGlite): Promise<Catalog>;
export declare function markFresh(table: string, one: Rows, two: Rows | undefined): unknown[][];
export declare function readList(files: SqlFile[], lists?: Lists): Promise<{ bare: Catalog; hosted: Catalog }>;
export declare function compareCatalogs(old: Catalog, start: Catalog): string[];
export declare function compareLists(migrations: SqlFile[], start: SqlFile[], lists?: Lists): Promise<{ differences: string[]; fresh: string[] }>;
export declare function freshCells(list: { hosted: Catalog }, lists?: Lists): string[];
export declare function renderStartSchema(old: { bare: Catalog; hosted: Catalog }, empty: { bare: Catalog; hosted: Catalog }, source: SqlFile[], lists?: Lists): string;
export declare function makeStartSchema(files: SqlFile[], lists?: Lists): Promise<{ sql: string; differences: string[]; fresh: string[] }>;
