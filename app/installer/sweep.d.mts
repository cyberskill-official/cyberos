// Types for installer/sweep.mjs (the catalog sweep, one implementation for the tests and the installer).
export type Held = { grantee: string; kind: string; object: string; privilege: string; source: string };
export type DeclaredEntry = { grantee: string; kind: string; object: string; privilege: string; platform?: true };
export type QueryDb = { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> };
export type SweepResult<E extends DeclaredEntry = DeclaredEntry> = { undeclared: Held[]; missing: E[] };
export declare const key: (e: { grantee: string; kind: string; object: string; privilege: string }) => string;
export declare const PRIVATE_SCHEMA: string;
export declare function privateSchemaAccess(db: QueryDb): Promise<Held[]>;
export declare function heldPrivileges(db: QueryDb): Promise<Held[]>;
export declare function effectivePrivileges(db: QueryDb): Promise<Held[]>;
export declare function sweep<E extends DeclaredEntry>(db: QueryDb, catalog: readonly E[]): Promise<SweepResult<E>>;
export declare const sweepReport: (r: SweepResult) => string[];
