// Types for installer/upgrade.mjs (T-DIST01-06), so TypeScript tests can import it.
import type { CliRun, Step } from "./apply.mjs";
import type { Connect } from "./config.mjs";
import type { Manifest, Migration } from "./preflight.mjs";
import type { DeclaredEntry } from "./sweep.mjs";
import type { Check } from "./verify.mjs";
type Release = { manifest: Manifest; files: Map<string, Buffer>; links: Map<string, string>; migrations: Migration[] };
export declare class UpgradeError extends Error {}
export declare function restoreProcedure(o: { backup: { dir: string; manifestSha256: string; migration: string; unreadable?: string[] } | null; target: string; runId: string; deployOnly?: boolean }): string[];
export declare function upgrade(o: { release: Release; values: Record<string, string>; catalog: readonly DeclaredEntry[]; connect: Connect; runCli: CliRun; runVercel: CliRun;
  fetch: typeof globalThis.fetch; operator: string; backupDir: string; resume?: string | null; log?: (line: string) => void; ambient?: Record<string, string | undefined>; wait?: (ms: number) => Promise<void> }):
  Promise<{ steps: Step[]; checks: Check[]; outcome: string; flagOn: boolean; restore: string[] | null; runId: string; backup?: { manifestSha256: string; migration: string; tables: number; rows: number } | null }>;
export declare function restore(o: { release: Release; values: Record<string, string>; catalog: readonly DeclaredEntry[]; connect: Connect; runCli: CliRun; runVercel: CliRun; fetch: typeof globalThis.fetch; backupDir: string; objectsDir?: string | null; acceptMissing?: number | null;
  manifestSha256: string; log?: (line: string) => void; ambient?: Record<string, string | undefined>; wait?: (ms: number) => Promise<void>;
  /** The store the confirm step writes the GOD record's receipt to (tests; otherwise from BLOB_READ_WRITE_TOKEN), null for none. */
  godStore?: import("./god-anchor.mjs").WritableStore | null }): Promise<{ steps: Step[]; checks: Check[]; outcome: string; lost: string[];
  /** The restore entry whose receipt the confirm step did not write, and its pending receipt file (null when it could not be written). */
  unconfirmed: { seq: number; pending: string | null } | null }>;
