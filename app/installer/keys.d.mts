// Types for installer/keys.mjs (T-KEYS01-01), so TypeScript tests can import it.
import type { DbClient } from "./config.mjs";
export type SlotIdentity = { keyId: string; profileId: string; ownerKind: "organization" | "member"; ownerUser: string | null; kekVersion: number };
export type Sealed = { ciphertext: string; nonce: string };
export declare const KEYS_USAGE: string;
export declare const RESET_CAUSES: string[];
export declare function parseKeysArgs(argv: string[]): { command: "rotate" | "reset"; cause?: string; config?: string } | null;
export declare const slotAad: (s: SlotIdentity) => Buffer;
export declare function seal(plain: string, s: SlotIdentity, kek: Buffer): Sealed;
export declare function unseal(sealed: Sealed, s: SlotIdentity, kek: Buffer): string | null;
export declare class KeysError extends Error {}
export declare function rotateAll(client: DbClient & { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> }, keks: { current: number; keys: Map<number, Buffer> }): Promise<{ rotated: number; current: number; total: number }>;
export declare function keysMain(argv: string[], deps: unknown): Promise<number>;
