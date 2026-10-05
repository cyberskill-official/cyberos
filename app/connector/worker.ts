// One job, end to end (T-AIPORT01-02; architecture §7 Claim → Execute → Result; spec REQ-AI-02, REQ-AI-08–11).
// The lease is renewed while the runtime works; losing it aborts the runtime call and nothing is posted (the server would refuse
// it anyway). The runtime call is bounded by the request timeout and the job expiry. The result is posted with one idempotency
// key per job, so a retry after a dropped connection can never create a second proposal. A refused job (tool output, invalid
// request or output, refused endpoint, runtime error) is reported with its reason and nothing is proposed.
import { randomUUID } from "node:crypto";
import { runtimeUrl } from "./endpoint.ts";
import { JobRefused, buildChatBody, postJson, readChatResponse, validateRequest, type Material, type RuntimeConfig } from "./runtime.ts";
import { DeviceRefused, LeaseLost, type Claimed, type ServerClient } from "./server.ts";

export const CHAT_PATH = "/v1/chat/completions";
export const ALLOWED_RUNTIME_PATHS = [CHAT_PATH] as const;

export type JobOutcome =
  | { kind: "stored"; jobId: string; proposalId: string; staleDraft: boolean }
  | { kind: "failed"; jobId: string; reason: string; detail: string }
  | { kind: "lease_lost"; jobId: string; detail: string };

export type WorkerDeps = {
  server: ServerClient; runtime: RuntimeConfig; fetchFn: typeof fetch;
  runtimeHeaders?: Record<string, string>;            // e.g. the runtime's own API token (LM Studio), from the protected store
  renewEveryMs?: number; retries?: number; sleep?: (ms: number) => Promise<void>; log?: (m: string) => void;
};

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Retry a server write on transport or 5xx errors only; a refusal (401/403/412/4xx) is final. */
async function withRetry<T>(fn: () => Promise<T>, retries: number, sleep: (ms: number) => Promise<void>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); } catch (e) {
      const transient = !(e instanceof DeviceRefused) && !(e instanceof LeaseLost) && !(e instanceof Error && "status" in e && Number((e as { status: number }).status) < 500);
      if (!transient || attempt >= retries) throw e;
      await sleep(500 * 2 ** attempt);
    }
  }
}

function materialOf(raw: unknown): { material: Material; warnings: string[] } {
  const m = (raw && typeof raw === "object" ? raw : {}) as Partial<Material>;
  const ctx = Array.isArray(m.selected_context) ? m.selected_context : [];
  const warnings = ctx.filter((c) => c.content == null).map((c) => `selected ${c.ref_type} ${c.ref_id} was not available to the connector and was not sent`);
  return { material: { source_draft: m.source_draft ?? null, selected_context: ctx.filter((c) => c.content != null) }, warnings };
}

export async function runJob(job: Claimed, d: WorkerDeps): Promise<JobOutcome> {
  const sleep = d.sleep ?? defaultSleep; const retries = d.retries ?? 3; const log = d.log ?? (() => {});
  const requestId = randomUUID();                     // one key per job: result or failure, retried with the same key
  const lease = new AbortController(); let leaseLost: string | null = null;
  const renewer = setInterval(() => {
    d.server.renew(job.job_id).catch((e: unknown) => { leaseLost = (e as Error).message; lease.abort(); });
  }, d.renewEveryMs ?? Math.max(1000, (job.lease_seconds * 1000) / 3));
  try {
    let outcome;
    try {
      const req = validateRequest(job.request, d.runtime);
      const { material, warnings } = materialOf(job.material);
      const body = buildChatBody(req, material, d.runtime);
      const url = runtimeUrl(d.runtime.origin, CHAT_PATH, ALLOWED_RUNTIME_PATHS);
      const budgetMs = Math.max(1, Math.min(req.timeout_seconds, job.expires_in_seconds)) * 1000;
      const raw = await postJson(d.fetchFn, url, body, AbortSignal.any([lease.signal, AbortSignal.timeout(budgetMs)]), d.runtimeHeaders);
      outcome = readChatResponse(raw, d.runtime, url);
      outcome.warnings.unshift(...warnings);
    } catch (e) {
      if (leaseLost) return { kind: "lease_lost", jobId: job.job_id, detail: leaseLost };
      const reason = e instanceof JobRefused ? e.reason : (e as { reason?: string }).reason === "endpoint_refused" ? "endpoint_refused" : "runtime_error";
      const detail = (e as Error).message;
      log(`job ${job.job_id} refused: ${reason} — ${detail}`);
      try { await withRetry(() => d.server.fail(job.job_id, reason, detail, requestId), retries, sleep); }
      catch (f) { if (f instanceof LeaseLost) return { kind: "lease_lost", jobId: job.job_id, detail: f.message }; throw f; }
      return { kind: "failed", jobId: job.job_id, reason, detail };
    }
    if (leaseLost) return { kind: "lease_lost", jobId: job.job_id, detail: leaseLost };
    try {
      const r = await withRetry(() => d.server.result(job.job_id, outcome, requestId), retries, sleep);
      return { kind: "stored", jobId: job.job_id, proposalId: r.proposal_id, staleDraft: r.stale_draft };
    } catch (e) {
      if (e instanceof LeaseLost) return { kind: "lease_lost", jobId: job.job_id, detail: e.message };
      throw e;
    }
  } finally {
    clearInterval(renewer);
  }
}

/** Poll for work: every 2 s after a job, backing off to 15 s while there is none (architecture §7). Stops on a device refusal. */
export async function pollLoop(d: WorkerDeps & { stop?: () => boolean; minPollMs?: number; maxPollMs?: number }): Promise<void> {
  const sleep = d.sleep ?? defaultSleep; const log = d.log ?? (() => {});
  const min = d.minPollMs ?? 2000; const max = d.maxPollMs ?? 15000; let wait = min;
  while (!d.stop?.()) {
    let c;
    try { c = await d.server.claim(); } catch (e) {
      if (e instanceof DeviceRefused) throw e;
      log(`claim failed: ${(e as Error).message}`); await sleep(wait); wait = Math.min(max, wait * 2); continue;
    }
    if (c.status === "claimed") { const o = await runJob(c, d); log(`job ${o.jobId}: ${o.kind}`); wait = min; continue; }
    await sleep(wait); wait = Math.min(max, Math.round(wait * 1.5));
  }
}
