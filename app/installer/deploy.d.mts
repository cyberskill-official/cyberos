// Types for installer/deploy.mjs (T-DIST01-06, install-deploy), so TypeScript tests can import it.
import type { CliRun } from "./apply.mjs";
export declare class DeployError extends Error {}
export declare function buildKeySwaps(files: Map<string, Buffer>): Map<string, string>;
export declare function writeBuildOutput(files: Map<string, Buffer>, links: Map<string, string>, dir: string): string;
export declare const deploymentUrl: (output: string) => string | null;
export declare function deployBuild(args: { files: Map<string, Buffer>; links: Map<string, string>; values: Record<string, string>; runVercel: CliRun;
  ambient?: Record<string, string | undefined>; log?: (line: string) => void }): Promise<{ url: string | null }>;
export declare function deployedDetail(d: { url: string | null }): string;
