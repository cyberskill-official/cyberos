// Types for cli/cyberos.mjs (T-CH01-04), so TypeScript tests can import it.
import type { Keychain } from "./lib.mjs";
export const USAGE: string;
export function main(argv: string[], io?: { stdout?: { write(s: string): unknown }; stderr?: { write(s: string): unknown }; keychain?: Keychain;
  fetch?: typeof fetch; open?: (url: string) => unknown; waitMs?: number; settingsFile?: string; platform?: string; stdin?: NodeJS.ReadableStream; env?: Record<string, string | undefined> }): Promise<number>;
