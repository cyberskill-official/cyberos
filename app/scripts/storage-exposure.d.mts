// Types for scripts/storage-exposure.mjs (the condition of DEC-602).
type Queryable = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> };
export declare const CONFIG_FILE: string;
export declare const NOT_SEEN: readonly string[];
export declare const PLATFORM_SCHEMAS: readonly string[];
export declare const REVIEWED_ROUTINES: Readonly<Record<string, { reason: string; text?: string[]; calls?: string[] }>>;
export declare function apiLists(toml: string): { lists: Array<{ table: string; key: string; value: string[] }>; problems: string[] };
export declare function configExposure(toml?: string): { schemas: string[]; searchPath: string[]; problems: string[] };
type Routine = { object: string; body: string; config: string; language: string; aggregate: boolean };
export declare function withoutComments(text: string): string;
export declare function storageReason(r: Routine): string | null;
export declare function routineReason(r: Routine): string | null;
export declare function databaseExposure(db: Queryable, configSchemas: readonly string[], searchPath?: readonly string[]): Promise<{ schemas: string[]; holders: string[]; settings: string[]; routines: number; problems: string[] }>;
