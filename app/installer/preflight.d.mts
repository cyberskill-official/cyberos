// Types for installer/preflight.mjs (T-DIST01-04), so TypeScript tests can import it.
export type Migration = { version: string; name: string };
export type Manifest = { format: string; version: string; schema_version?: string; candidate?: boolean; candidate_number?: number; files: { path: string; sha256: string; size: number }[]; links?: { path: string; target: string }[] };
export type ToolRun = (cmd: string, args: string[]) => { status: number | null; stdout: string };
export declare const FORMAT: string;
export declare const MAX_MEMBER: number;
export declare const MAX_ARCHIVE: number;
export declare const NODE_MAJOR_MIN: number;
export declare const TOOLS: { name: string; args: string[]; version: string }[];
export declare class PreflightError extends Error {}
export declare function ambientRefusals(env: Record<string, string | undefined>): string[];
export declare function checkTools(run: ToolRun, nodeVersion?: string): void;
export declare function pathRefusal(path: string): string | null;
export declare function resolveLink(name: string, links: Map<string, string>, files: Set<string>): string;
export declare function readArchive(archive: Uint8Array, bounds?: { maxMember?: number; maxArchive?: number }): { files: Map<string, Buffer>; links: Map<string, string> };
export declare function verifyRelease(archive: Uint8Array, signature: Uint8Array | string, signer: string): { manifest: Manifest; files: Map<string, Buffer>; links: Map<string, string> };
export declare function releaseName(manifest: Manifest): string;
export declare const RELEASE_NAME: RegExp;
export declare function releaseMigrations(files: Map<string, Buffer>): Migration[];
export declare function compareMigrations(release: Migration[], applied: Migration[]): Migration[];
export declare function preflight(args: { archive: Uint8Array; signature: Uint8Array; signer: string; env: Record<string, string | undefined>; run: ToolRun; nodeVersion?: string }):
  { manifest: Manifest; files: Map<string, Buffer>; links: Map<string, string>; migrations: Migration[] };
