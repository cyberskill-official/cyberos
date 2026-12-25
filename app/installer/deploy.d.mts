// Types for installer/deploy.mjs (T-DIST01-06, install-deploy), so TypeScript tests can import it.
import type { CliRun } from "./apply.mjs";
export declare class DeployError extends Error { state?: "production-not-promoted" | "production-unverified" }
export declare function buildKeySwaps(files: Map<string, Buffer>): Map<string, string>;
export declare function writeBuildOutput(files: Map<string, Buffer>, links: Map<string, string>, dir: string, release: string): string;
export declare const RELEASE_VARIABLE: string;
export declare const deploymentUrl: (output: string) => string | null;
export declare const PRODUCTION: Readonly<{ SERVED: "production-served"; NOT_PROMOTED: "production-not-promoted"; UNVERIFIED: "production-unverified" }>;
export declare const REREAD_MS: readonly number[];
export declare const DOMAIN_PAGES: number;
export type ProductionState = (typeof PRODUCTION)[keyof typeof PRODUCTION];
export declare function productionState(args: { url: string | null; values: Record<string, string>; fetch: typeof fetch; timeoutMs?: number }):
  Promise<{ state: ProductionState; domains: string[]; other: string[]; why?: string }>;
export declare function notServing(state: ProductionState): string;
export declare function deployBuild(args: { files: Map<string, Buffer>; links: Map<string, string>; release: string; values: Record<string, string>; runVercel: CliRun;
  fetch: typeof fetch; ambient?: Record<string, string | undefined>; log?: (line: string) => void; wait?: (ms: number) => Promise<void> }): Promise<{ url: string; domains: string[] }>;
export declare function deployedDetail(d: { url: string; domains: string[] }): string;
