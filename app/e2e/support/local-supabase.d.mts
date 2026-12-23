// Types for e2e/support/local-supabase.mjs, so TypeScript tests can import it.
import type { PGlite } from "@electric-sql/pglite";
import type { Server } from "node:http";
export const LOCAL: { port: number; anonKey: string; serviceKey: string; jwtSecret: string };
export function entitleLocal(db: unknown): Promise<void>;
export function start(o?: { port?: number; quiet?: boolean }): Promise<{ server: Server; db: PGlite; close: () => Promise<void> }>;
