// Types for installer/accounts-files.mjs (restore-auth-storage), so TypeScript tests can import it.
import type { QueryDb } from "./sweep.mjs";
export type StoredFile = { sha256: string; size: number; mime: string; path: string };
export declare const BUCKET: string;
export declare class FilesError extends Error {}
export declare function referencedFiles(db: QueryDb): Promise<StoredFile[]>;
export declare function restoredPeople(db: QueryDb): Promise<{ id: string; email: string }[]>;
export declare function saveFiles(o: { values: Record<string, string>; fetch: typeof globalThis.fetch; files: StoredFile[]; dir: string }): Promise<number>;
export declare function recreateAccounts(o: { values: Record<string, string>; fetch: typeof globalThis.fetch; people: { id: string; email: string }[] }): Promise<{ created: number; existing: number; failed: number }>;
export declare function restoreFiles(o: { values: Record<string, string>; fetch: typeof globalThis.fetch; files: StoredFile[]; dir: string }): Promise<{ uploaded: number; present: number; missing: number; failed: number }>;
