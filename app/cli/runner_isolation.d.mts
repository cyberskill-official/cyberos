// Types for cli/runner_isolation.mjs (T-RUN01-03, revision v0.31 R1 and R4), so TypeScript tests can import it.
import type { Run } from "./runner_merge.mjs";
export const PROBE_TIMEOUT_MS: number;
export const PROBE_RESULTS: ["read_file", "read_env", "read_memory", "write_file"];
export const PROBE_JS: string;
export type ProbeResults = { read_file: boolean; read_env: boolean; read_memory: boolean; write_file: boolean };
export function probeIsolation(o: { wrapper: string[]; node?: string; runnerDir: string; cwd: string; run?: Run; pid?: number; env?: Record<string, string | undefined>;
  timeoutMs?: number }): Promise<{ isolated: boolean; results: ProbeResults | null; why: string | null }>;
export function snapshotTree(o: { store: string; worktree: string; start: string; run?: Run; env?: Record<string, string | undefined> }): Promise<string>;
export type Signing = { key: string; name: string; email: string };
export function signingArgs(signing: Signing): string[];
export function signedCommit(o: { store: string; tree: string; parents: string[]; message: string; signing: Signing; run?: Run; env?: Record<string, string | undefined> }): Promise<string>;
export function mergeTree(o: { store: string; head: string; base: string; run?: Run; env?: Record<string, string | undefined> }): Promise<{ tree?: string; conflict?: boolean }>;
export const GOD_PY: string;
export function godList(o: { text: string | null; run?: Run; python?: string; env?: Record<string, string | undefined> }): Promise<{ god?: string[]; error?: string }>;
export function listsLogin(god: string[] | undefined, login: string): boolean;
export function tomlAt(o: { store: string; rev: string; run?: Run; env?: Record<string, string | undefined> }): Promise<string | null>;
