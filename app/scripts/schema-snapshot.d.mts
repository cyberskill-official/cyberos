// Types for scripts/schema-snapshot.mjs (the schema snapshot of the migrations).
export declare const PRIVATE_SCHEMA: string;
export declare function buildSnapshot(dir?: string): Promise<{ text: string; files: string[] }>;
export declare const sha256: (text: string) => string;
