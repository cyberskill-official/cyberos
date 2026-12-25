// Types for installer/god-secret-scan.mjs (T-GOD02-14), so TypeScript tests can import it.
import type { DbClient } from "./config.mjs";
export declare const GOD_SECRET_SCAN_USAGE: string;
export declare const KEY_SHAPE: RegExp;
export declare const ADAPTER_KEY_SHAPES: RegExp[];
export declare function parseScanArgs(argv: string[]): { config?: string } | null;
export declare function keyShapedFields(inputs: unknown): string[];
export declare function statementInputs(statement: string | null): Record<string, unknown> | null | undefined;
export declare function scanGodSecrets(client: Pick<DbClient, "query">, batch?: number): Promise<{ acts: { id: string; state: string; fields: string[] }[]; entries: { seq: number; fields: string[] }[]; unreadActs: { id: string; state: string }[]; unread: number[]; read: { acts: number; entries: number } }>;
export declare function godSecretScanMain(argv: string[], deps: unknown): Promise<number>;
