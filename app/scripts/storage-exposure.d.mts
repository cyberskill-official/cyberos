// Types for scripts/storage-exposure.mjs (the condition of DEC-602).
type Queryable = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> };
export declare const CONFIG_FILE: string;
export declare const NOT_SEEN: readonly string[];
export declare const REVIEWED_ROUTINES: Readonly<Record<string, string>>;
export declare function apiLists(toml: string): { lists: Array<{ table: string; key: string; value: string[] }>; problems: string[] };
export declare function configExposure(toml?: string): { schemas: string[]; problems: string[] };
export declare function routineReason(r: { body: string; config: string; language: string; aggregate: boolean }): string | null;
export declare function databaseExposure(db: Queryable, configSchemas: readonly string[]): Promise<{ schemas: string[]; holders: string[]; settings: string[]; routines: number; problems: string[] }>;
