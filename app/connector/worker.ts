// One job, end to end (T-AIPORT01-02; architecture §7 Claim → Execute → Result; spec REQ-AI-02, REQ-AI-08–11).
// The lease is renewed while the runtime works; losing it aborts the runtime call and nothing is posted (the server would refuse
// it anyway). The runtime call is bounded by the request timeout and the job expiry. The result is posted with one idempotency
// key per job, so a retry after a dropped connection can never create a second proposal. A refused job (tool output, invalid
// request or output, refused endpoint, runtime error) is reported with its reason and nothing is proposed.
import { createHash, randomUUID } from "node:crypto";
import { runtimeUrl } from "./endpoint.ts";
import { adapterFor } from "./adapters.ts";
import { assess, probeExposure, tierRank, type Attestation, type ExposureProbe } from "./assurance.ts";
import { JobRefused, isObj, postJson, validateRequest, type ChatOutcome, type Material, type RuntimeConfig } from "./runtime.ts";
import { DeviceRefused, LeaseLost, ServerError, type Claimed, type ServerClient } from "./server.ts";
import { refusalWords, resultRefusal } from "./refusal.ts";

export type JobOutcome =
  | { kind: "stored"; jobId: string; proposalId: string; staleDraft: boolean }
  | { kind: "failed"; jobId: string; reason: string; detail: string }
  | { kind: "refused"; jobId: string; reason: string }
  | { kind: "lease_lost"; jobId: string; detail: string }
  // the server refused the device on a call about this job (401/403: the pairing was revoked or the membership ended). The job
  // ends as with a lost lease; the next claim decides whether the device is still accepted (REC-AUDIT-006 L-2)
  | { kind: "device_refused"; jobId: string; detail: string };

export type WorkerDeps = {
  server: ServerClient; runtime: RuntimeConfig; fetchFn: typeof fetch;
  runtimeToken?: string | null;                       // the runtime's own API token (LM Studio), from the protected store
  probe?: ExposureProbe;                              // listener-exposure probe (default: connect to this machine's non-loopback addresses)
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

/** The material of a claimed job. A device's claim carries the material as JSON. An agent identity's claim carries the exact JSON
 *  text of the material and the SHA-256 of the UTF-8 bytes of that text. The worker reads the text only when its digest is the
 *  digest that the claim names. Else the worker refuses the job invalid_request, and nothing is proposed. A digest with no text
 *  gets the same refusal (T-GOD02-05; ADR-016 point 1a). */
export function claimMaterial(job: Pick<Claimed, "material" | "material_text" | "material_sha256">): unknown {
  if (job.material_text === undefined) {
    if (typeof job.material_sha256 === "string") throw new JobRefused("invalid_request", "the claim names a material digest and carries no material text");
    return job.material;
  }
  if (typeof job.material_text !== "string" || typeof job.material_sha256 !== "string"
      || createHash("sha256").update(job.material_text, "utf8").digest("hex") !== job.material_sha256) {
    throw new JobRefused("invalid_request", "the material text does not match its digest");
  }
  try { return JSON.parse(job.material_text); } catch { throw new JobRefused("invalid_request", "the material text is not JSON"); }
}

/** A count of seconds of the server's answer, or the default when the answer has none (REC-AUDIT-005 connector-1#4): setInterval runs a
 *  NaN delay each millisecond, and a NaN time limit ends the job at once. */
const secondsOr = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fallback);
/** The lease of a claim and the time to its expiry when the claim names none: the values that the server gives a job. */
const LEASE_SECONDS = 60;
const EXPIRES_SECONDS = 600;

export type ExecuteInput = { request: unknown; material: unknown; assurance?: unknown };
export type ExecuteOptions = {
  fetchFn: typeof fetch; runtime: RuntimeConfig; runtimeToken?: string | null; probe?: ExposureProbe; signal: AbortSignal;
  /** Called with the exact runtime URL and body just before dispatch — request capture for AC-05 (evaluation harness). */
  onDispatch?: (url: string, body: Record<string, unknown>) => void;
};

/** The one inference path, shared by real jobs (runJob) and the evaluation harness (eval.ts): validate the neutral request,
 *  detect the route (present, local, capabilities), label the assurance tier and refuse below the required one, build the
 *  allow-listed body, call the runtime, read the answer (tool calls and proposals without the draft's shape refused). Throws JobRefused with a fixed reason. */
export async function execute(input: ExecuteInput, o: ExecuteOptions): Promise<ChatOutcome> {
  const req = validateRequest(input.request, o.runtime);
  const { material, warnings } = materialOf(input.material);
  const adapter = adapterFor(o.runtime.kind);
  // Route checks before any content is sent (plan §4.6): present and local, required capabilities, assurance tier.
  const det = await adapter.detect({ fetchFn: o.fetchFn, rt: o.runtime, token: o.runtimeToken ?? null, signal: o.signal });
  // with no token the runtime tells nothing about the model, so the missing token is the reason (REC-AUDIT-005 connector-1#10)
  if (det.auth === "token_missing") throw new JobRefused("runtime_error", "the runtime enforces an API token and none is stored: run `connector runtime-token`");
  if (!det.model_present || !det.model_local) throw new JobRefused("route_not_local", `${o.runtime.model}: ${det.local_basis}`);
  const missing = req.required_capabilities.filter((c) => !(det.capabilities as Record<string, boolean>)[c]);
  if (missing.length) throw new JobRefused("capability_missing", `required capabilities not detected: ${missing.join(", ")}`);
  const port = Number(new URL(o.runtime.origin).port);
  const a = isObj(input.assurance) ? input.assurance : {};
  const required = typeof a.required_tier === "string" ? a.required_tier : "T2";
  const assurance = assess(o.runtime, det, await (o.probe ?? probeExposure)(port), required, (isObj(a.attestation) ? a.attestation : null) as Attestation);
  if (tierRank(assurance.tier) < tierRank(required)) {
    throw new JobRefused("assurance_unmet", `tier ${assurance.tier} below required ${required}` + (assurance.failed.length ? `; failed: ${assurance.failed.join(", ")}` : "") + `; ${assurance.attestation_note}`);
  }
  const body = adapter.buildBody(req, material, o.runtime, det);
  const url = runtimeUrl(o.runtime.origin, adapter.chatPath, adapter.allowedPaths);
  o.onDispatch?.(url, body);
  const raw = await postJson(o.fetchFn, url, body, o.signal, adapter.headers(o.runtimeToken ?? null));
  const outcome = adapter.readResponse(raw, o.runtime, url, material.source_draft);
  Object.assign(outcome.observed, {
    assurance, runtime_version: det.runtime_version, context_length: det.context_length, num_ctx: (body.options as { num_ctx?: number } | undefined)?.num_ctx ?? null,
    digest: det.digest, quantization: det.quantization, loaded_before: det.loaded, capabilities: det.capabilities,
  });
  outcome.warnings.unshift(...det.warnings);
  outcome.warnings.unshift(...warnings);
  return outcome;
}

/** A refusal of a call about one held job (renew, result, fail) ends that job, not the device: 412 (the lease or the job lapsed)
 *  and 401/403 alike, since connector_held_job refuses a membership that ended with 403 (REC-AUDIT-005 db-discovery-ai-3#4). The
 *  next claim decides whether the device itself is still accepted. */
const endsJob = (e: unknown) => e instanceof LeaseLost || e instanceof DeviceRefused;
/** The outcome of a job that a refusal ended: device_refused for 401/403, else lease_lost (L-2). */
const ended = (jobId: string, e: unknown): JobOutcome =>
  ({ kind: e instanceof DeviceRefused ? "device_refused" : "lease_lost", jobId, detail: (e as Error).message });

export async function runJob(job: Claimed, d: WorkerDeps): Promise<JobOutcome> {
  const sleep = d.sleep ?? defaultSleep; const retries = d.retries ?? 3; const log = d.log ?? (() => {});
  const requestId = randomUUID();                     // one key per job: result or failure, retried with the same key
  const lease = new AbortController(); let leaseLost: unknown = null;
  // a renewal is retried on a transport error, a timeout or a 5xx like result and fail; a 412 or a refusal ends the lease at once
  // one renewal in flight at a time (aiport01-pin-reconnect): a tick while a renewal and its retries still run sends nothing, so
  // slow answers never stack renewals of one claim
  let renewing = false;
  const renewer = setInterval(() => {
    if (renewing) return;
    renewing = true;
    withRetry(() => d.server.renew(job.job_id, job.claim_id), retries, sleep).catch((e: unknown) => { leaseLost = e ?? new Error("lease lost"); lease.abort(); })
      .finally(() => { renewing = false; });
  }, d.renewEveryMs ?? Math.max(1000, (secondsOr(job.lease_seconds, LEASE_SECONDS) * 1000) / 3));
  // the job's material, held in memory for this job only: never written to disk, dropped at its result, failure or lost lease
  const held: { material: unknown } = { material: null };
  try {
    let outcome;
    try {
      const budgetMs = Math.max(1, Math.min(Number((job.request as { timeout_seconds?: number })?.timeout_seconds) || 600, secondsOr(job.expires_in_seconds, EXPIRES_SECONDS))) * 1000;
      held.material = claimMaterial(job);
      outcome = await execute({ request: job.request, material: held.material, assurance: job.assurance },
        { fetchFn: d.fetchFn, runtime: d.runtime, runtimeToken: d.runtimeToken, probe: d.probe, signal: AbortSignal.any([lease.signal, AbortSignal.timeout(budgetMs)]) });
    } catch (e) {
      if (leaseLost) return ended(job.job_id, leaseLost);
      const reason = e instanceof JobRefused ? e.reason : (e as { reason?: string }).reason === "endpoint_refused" ? "endpoint_refused" : "runtime_error";
      const detail = (e as Error).message;
      log(`job ${job.job_id} refused: ${reason} — ${detail}`);
      try { await withRetry(() => d.server.fail(job.job_id, job.claim_id, reason, detail, requestId), retries, sleep); }
      catch (f) { if (endsJob(f)) return ended(job.job_id, f); throw f; }
      return { kind: "failed", jobId: job.job_id, reason, detail };
    }
    if (leaseLost) return ended(job.job_id, leaseLost);
    try {
      const r = await withRetry(() => d.server.result(job.job_id, job.claim_id, outcome, requestId), retries, sleep);
      if (r.status === "refused") {   // REQ-AI-13: the server ended the request and stored nothing; final, no retry, no failure report
        log(`job ${job.job_id} result refused by the server: ${r.reason}; nothing was stored`);
        return { kind: "refused", jobId: job.job_id, reason: r.reason };
      }
      return { kind: "stored", jobId: job.job_id, proposalId: r.proposal_id, staleDraft: r.stale_draft };
    } catch (e) {
      if (endsJob(e)) return ended(job.job_id, e);
      // connector_result refused the output itself (its shape rule, its result checks and the result's assurance, 0031/0033/0034):
      // end the job failed instead of rethrowing, so the job does not wait for its lease. The same key is reused: that refusal
      // rolled back and stored nothing. Any other error is rethrown. This includes a 500 (a database error that the API
      // does not name) and another 422 (for example core:input_shape, a value that the database cannot read). The lease then lapses
      // and the job is claimed again.
      const reason = e instanceof ServerError && e.status === 422 ? resultRefusal(e.serverMessage) : null;
      if (!reason) throw e;
      const detail = refusalWords((e as ServerError).serverMessage);   // the former words: the stored detail is as before 0156
      log(`job ${job.job_id} result refused by the server: ${reason} — ${detail}`);
      try { await withRetry(() => d.server.fail(job.job_id, job.claim_id, reason, detail, requestId), retries, sleep); }
      catch (f) { if (endsJob(f)) return ended(job.job_id, f); throw f; }
      return { kind: "failed", jobId: job.job_id, reason, detail };
    }
  } finally {
    clearInterval(renewer);
    held.material = null; delete job.material; delete job.material_text;
  }
}

/** `connector run`'s stop (REC-AUDIT-005 connector-1#5): the first SIGINT or SIGTERM stops the loop after the current job; a
 *  second quits at once (130), and the job it cuts off is claimed again when its lease lapses. */
export function stopOnSignals(log: (m: string) => void, proc: { on(signal: "SIGINT" | "SIGTERM", fn: () => void): unknown; exit(code: number): unknown } = process): () => boolean {
  let stopping = false;
  const onSignal = () => {
    if (stopping) { proc.exit(130); return; }
    stopping = true; log("stopping after the current job; press Ctrl-C again to quit now");
  };
  proc.on("SIGINT", onSignal); proc.on("SIGTERM", onSignal);
  return () => stopping;
}

/** Poll for work: every 2 s after a job, backing off to 15 s while there is none (architecture §7). Stops on a device refusal
 *  from claim, and only there: an error from one job (a server answer runJob does not classify, a refusal that concerns that job
 *  alone, such as a membership that ended) leaves the job to its lease and the loop goes on, because the next claim decides
 *  whether the device is still accepted (REC-AUDIT-005 H1). */
export async function pollLoop(d: WorkerDeps & { stop?: () => boolean; minPollMs?: number; maxPollMs?: number }): Promise<void> {
  const sleep = d.sleep ?? defaultSleep; const log = d.log ?? (() => {});
  const min = d.minPollMs ?? 2000; const max = d.maxPollMs ?? 15000; let wait = min; let oddClaim = false;
  while (!d.stop?.()) {
    let c;
    try { c = await d.server.claim(); } catch (e) {
      if (e instanceof DeviceRefused) throw e;
      log(`claim failed: ${(e as Error).message}`); await sleep(wait); wait = Math.min(max, wait * 2); continue;
    }
    if (c.status === "claimed") {
      wait = min; oddClaim = false;
      try { const o = await runJob(c, d); log(`job ${o.jobId}: ${o.kind}`); }
      catch (e) { log(`job ${c.job_id} ended without an outcome: ${(e as Error).message}; its lease will lapse`); await sleep(wait); }
      continue;
    }
    const status: unknown = (c as { status?: unknown }).status;   // the server's JSON as it came, not as it is typed
    // logged once for each run of odd answers: a normal answer ends the run, so a later odd answer is logged again (sm-batch-a review)
    if (status === "busy" || status === "none") oddClaim = false;
    else if (!oddClaim) { oddClaim = true; log("claim answered an unexpected body (not claimed, busy or none): check the server address"); }
    await sleep(wait); wait = Math.min(max, Math.round(wait * 1.5));
  }
}
