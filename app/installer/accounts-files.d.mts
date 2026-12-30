// Types for installer/accounts-files.mjs (restore-auth-storage), so TypeScript tests can import it.
import type { QueryDb } from "./sweep.mjs";
export type StoredFile = { sha256: string; size: number; mime: string; path: string };
export declare const BUCKET: string;
export declare const CALL_TIMEOUT_MS: number;
export declare function referencedFiles(db: QueryDb): Promise<StoredFile[]>;
export declare function restoredPeople(db: QueryDb): Promise<{ id: string; email: string }[]>;
export declare function saveFiles(o: { values: Record<string, string>; fetch: typeof globalThis.fetch; files: StoredFile[]; dir: string }): Promise<{ saved: number; unreadable: string[] }>;
export declare function backupFiles(source: { read(rel: string): Promise<Uint8Array | null> }): Promise<{ sha256: string; size: number }[]>;
export declare function findFile(f: { sha256: string; size: number }, dirs: (string | null)[]): Buffer | null;
export declare const SIGN_IN_RIGHTS: string;
export declare function signInTablesAllowed(db: QueryDb): Promise<boolean>;
export declare function recreateAccounts(o: { values: Record<string, string>; fetch: typeof globalThis.fetch; withClient: <T>(fn: (db: QueryDb) => Promise<T>) => Promise<T>; people: { id: string; email: string }[] }): Promise<{ created: number; existing: number; failed: number; reasons: string[]; kept: number }>;
export declare function restoreFiles(o: { values: Record<string, string>; fetch: typeof globalThis.fetch; files: StoredFile[]; dirs: (string | null)[] }): Promise<{ uploaded: number; present: number; missing: number; failed: number }>;
