// Types for installer/apply.mjs (T-DIST01-05), so TypeScript tests can import it.
import type { Connect, DbClient } from "./config.mjs";
import type { Manifest, Migration } from "./preflight.mjs";
export type Step = { step: string; result: "ok" | "failed"; detail: string; at: string };
export type CliResult = { status: number | null; stdout: string; signal?: string | null; error?: string | null };
export type CliRun = (args: string[], opts: { cwd: string; env: Record<string, string> }) => CliResult | Promise<CliResult>;
export declare class ApplyError extends Error { constructor(step: string, message: string, written: boolean); step: string; written: boolean; steps?: Step[] }
export declare function readAppliedMigrations(client: Pick<DbClient, "query">): Promise<Migration[]>;
export declare function checkStaged(dir: string, manifest: Manifest, migrations: Migration[], step?: string): void;
export declare function stageMigrations(files: Map<string, Buffer>, manifest: Manifest, migrations: Migration[], dir?: string): string;
export declare function cliTarget(dbUrl: string, caFile: string, ambient?: Record<string, string | undefined>): { url: string; env: Record<string, string>; secrets: string[] };
export declare const listedFiles: (output: string) => string[];
export declare function applyRelease(args: {
  release: { manifest: Manifest; files: Map<string, Buffer>; migrations: Migration[] };
  values: Record<string, string>; connect: Connect; runCli: CliRun; log?: (line: string) => void;
  stage?: typeof stageMigrations; ambient?: Record<string, string | undefined>; firstOwner?: boolean;
}): Promise<Step[]>;
