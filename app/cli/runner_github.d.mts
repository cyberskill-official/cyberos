// Types for cli/runner_github.mjs (T-RUN01-03), so TypeScript tests can import it.
import type { CodeHost } from "./runner_merge.mjs";
export class CodeHostError extends Error { constructor(code: string, message: string, status?: number, transient?: boolean); code: string; status?: number; transient: boolean; }
export function rateLimited(status: number, remaining: string | null, message: unknown): boolean;
export function githubHost(o: { token: string; api?: string; web?: string; fetchImpl?: typeof fetch; timeoutMs?: number }): CodeHost;
