// Types for installer/verify.mjs (T-DIST01-05), so TypeScript tests can import it.
import type { Migration } from "./preflight.mjs";
import type { DeclaredEntry, QueryDb } from "./sweep.mjs";
export type Check = { name: string; ok: boolean; detail: string };
export declare function readOnly<T>(client: QueryDb, fn: (db: QueryDb) => Promise<T>, timeout?: string): Promise<T>;
export declare function parseCatalog(bytes: Uint8Array): DeclaredEntry[];
export declare function verifyDatabase(db: QueryDb, opts: { migrations: Migration[]; catalog: readonly DeclaredEntry[]; firstOwnerEmail: string; firstOwnerRequired?: boolean }): Promise<Check[]>;
export declare function verifySignIn(values: Record<string, string>, fetch: typeof globalThis.fetch, options?: { requireSignup?: boolean; timeoutMs?: number }): Promise<Check>;
