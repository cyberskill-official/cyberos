// Cloud providers: the adapter registry and the server's sender (T-KEYS01-04; spec REQ-KEY-11, AC-75; REQ-AI-02, REQ-AI-13;
// ADR-010 points 4 to 6; DEC-300, DEC-093). Server only: the request route schedules a send after its answer and the cron sweep
// sends what is left (app/src/app/api/v1/inference/requests, app/src/app/api/v1/cron/inference).
//
// One send: claim the job (cloud_claim, migration 0114: lease 180 s, never a connector's) just before sending; build the provider
// request from the job's captured neutral request and its material with the workstation path's own builder (connector/runtime.ts
// buildChatBody: the same instruction, the same user content), mapped by the profile's adapter; ask the injected resolver for the
// key; POST to the profile's endpoint over the platform fetch (verified TLS, no redirect) with a 120-second timeout; map the answer
// to the neutral response {proposal, usage, observed, warnings} and store it through cloud_result, which validates and reconciles it
// exactly as a workstation result (same database functions), or end the job through cloud_fail.
// The key is put only into that one request's header and goes out of scope when the call ends: never logged, stored, returned or
// put in an error. A provider failure is reduced to a code and its HTTP status (ADR-010 point 6): 401 is key_invalid, any other
// non-2xx its own code; no other source or profile is tried (REQ-KEY-06).
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildChatBody, containsToolOutput, isObj, JobRefused, parseProposal, PROMPT_SHA256, type DraftRef, type NeutralRequest } from "../../../connector/runtime.ts";
import { refusalWords, resultRefusal } from "../../../connector/refusal.ts";
import { DomainError, fromPostgres } from "../errors";
import { adapterOf, cloudEndpointIssue, type CloudAdapter } from "./registry";
import { configuredKeks, decryptForSend } from "../keys";
import { INFERENCE_REFUSAL_CODES, type InferenceRequestResult, type RefusalReason } from "../inference";

export * from "./registry";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

/** Why the server ended a cloud job failed, declared once (DEC-248 clause 1): cloud_fail's own list (0114) is pinned to it in
 *  tests/provider_adapter.test.ts. A provider's answer is never stored, only one of these and the HTTP status.
 *  The reason is also how the server tells the database what happened at the provider (DEC-323, 0134): an organization-key job's
 *  reservation is released for a job never sent or refused by the provider with an error, and settled at its estimate when the
 *  provider answered (invalid_output, tool_call_output) or the outcome is unknown (provider_timeout, provider_unreachable):
 *  cloud_failure_charged, pinned in tests/api/cloud_spend.test.ts. A send that never reached the provider (provider_not_reached:
 *  the name did not resolve, the connection was refused, or the TLS certificate check failed) is released (DEC-324, 0138). */
export const CLOUD_FAILURE_REASONS = [
  "key_unavailable",        // the resolver had no usable key (T-KEYS01-05 decides which; until then always)
  "key_invalid",            // the provider answered 401: the key is not valid (ADR-010 point 4)
  "provider_forbidden",     // 403: not a key failure
  "provider_rate_limited",  // 429
  "provider_unavailable",   // 5xx
  "provider_error",         // any other non-2xx
  "provider_timeout",       // no answer within the send timeout
  "provider_unreachable",   // no answer at all and the request may have left (a reset, a dropped or timed-out connection, a redirect refused)
  "provider_not_reached",   // nothing left the server: name resolution, connection refused, TLS certificate check (DEC-324; notSent)
  "invalid_request",        // the job cannot be sent: no adapter, an endpoint off its host, a request the instruction does not serve
  "invalid_output",         // the answer is not one JSON object whose proposal has the draft's shape (DR-1, DEC-093)
  "tool_call_output",       // the answer carries a tool or function call (inference only)
] as const;
export type CloudFailureReason = (typeof CLOUD_FAILURE_REASONS)[number];
const isCloudReason = (v: unknown): v is CloudFailureReason => (CLOUD_FAILURE_REASONS as readonly unknown[]).includes(v);

/** The provider call's bound, below the hosting function's limit (ADR-010 point 5). */
export const SEND_TIMEOUT_MS = 120_000;
/** Both sending routes' maxDuration in seconds, and the sweep's stop: it claims no job after this many ms from its start. */
export const SEND_ROUTE_MAX_DURATION_S = 300;
export const SWEEP_DEADLINE_MS = SEND_ROUTE_MAX_DURATION_S * 1000 - SEND_TIMEOUT_MS - 30_000;

/** A job as cloud_claim hands it to the server (0114). */
export type ClaimedCloudJob = {
  status: "claimed"; job_id: string; claim_id: string; attempt: number; lease_seconds: number; expires_in_seconds: number;
  request: unknown; request_sha256: string; material: unknown; created_by: string; project_id: string;
  /** The source chosen at creation and the chosen row's id (0117): the only key this job can use (REQ-KEY-06). */
  key: { source: "organization" | "member" | null; key_id: string | null };
  profile: { id: string; adapter: string | null; endpoint: string | null; model_id: string };
};

/** The key for one send, supplied by the caller (T-KEYS01-05 brings the source choice, the rechecks and the decryption). */
export type KeyResolution = { ok: true; key: string } | { ok: false; code: string };
export type ResolveKey = (job: ClaimedCloudJob) => Promise<KeyResolution>;
/** No key at all: every send ends key_unavailable before anything leaves the server (tests). */
export const placeholderResolveKey: ResolveKey = async () => ({ ok: false, code: "key_unavailable" });
/** The routes' resolver (T-KEYS01-05; ADR-010 point 4): the job's chosen row, and only it, decrypted in memory for this one send. A row
 *  gone answers key_unavailable, an invalid one key_invalid; the database has already rechecked requester, conditions and slot. */
export const chosenKey = (db: SupabaseClient): ResolveKey => async (job) => {
  if (!job.key?.key_id) return { ok: false, code: "key_unavailable" };
  const k = await decryptForSend(db, job.key.key_id);
  return k.ok ? { ok: true, key: k.key } : { ok: false, code: k.code };
};

export type SendOptions = {
  resolveKey: ResolveKey;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  /** A loopback stub (http://127.0.0.1:<port>/…) sent to instead of the profile's endpoint: honoured only when NODE_ENV is
   *  "test", refused otherwise, so no production configuration can name it (ADR-010 point 5). */
  testEndpoint?: string;
  env?: Record<string, string | undefined>;
};

export type SendOutcome =
  | { status: "none"; job_id: string }                                   // not claimable now (taken, ended, not a cloud job)
  | { status: "stored"; job_id: string; proposal_id: string; stale_draft: boolean }
  | { status: "refused"; job_id: string; reason: string }               // REQ-AI-13 or REQ-KEY-06 at the send or the result: nothing stored
  | { status: "failed"; job_id: string; reason: CloudFailureReason; http_status: number | null }
  | { status: "lease_lost"; job_id: string };                           // the claim lapsed or the job was cancelled meanwhile

function sendUrl(adapter: CloudAdapter, endpoint: string | null, o: SendOptions): string | null {
  if (o.testEndpoint !== undefined) return o.testEndpoint;
  return cloudEndpointIssue(adapter.name, endpoint) === null ? endpoint : null;   // checked again: a row is never trusted alone
}

/** Claims the job just before sending and ends it stored, refused or failed (or reports it lost or not claimable). Throws only
 *  on a database error or maintenance (a send never leaves a held job silently: its lease lapses and it is sent again). */
export async function sendCloudJob(db: SupabaseClient, jobId: string, opts: SendOptions): Promise<SendOutcome> {
  const env = opts.env ?? process.env;
  if (opts.testEndpoint !== undefined && (env.NODE_ENV !== "test" || !/^http:\/\/127\.0\.0\.1:\d+\//.test(opts.testEndpoint))) {
    throw new Error("a test endpoint is a loopback stub, honoured only in the test environment");
  }
  const c = await call<ClaimedCloudJob | { status: "none" } | { status: "refused"; reason: string }>(db, "cloud_claim", { p_job: jobId });
  if (c.status === "refused") return { status: "refused", job_id: jobId, reason: c.reason };   // REQ-KEY-06 at the send (0117): no key read
  if (c.status !== "claimed") return { status: "none", job_id: jobId };
  const requestId = randomUUID();   // one key per job for its result or failure, as the workstation's (connector/worker.ts)
  const end = async (reason: CloudFailureReason, httpStatus: number | null = null, detail: string | null = null): Promise<SendOutcome> => {
    let r: { status: string };
    try {
      r = await call<{ status: string }>(db, "cloud_fail", { p_job: c.job_id, p_claim: c.claim_id, p_reason: reason, p_http_status: httpStatus, p_detail: detail, p_request_id: requestId });
    } catch (e) { if (e instanceof DomainError && (e.code === "STALE" || e.code === "FORBIDDEN")) return { status: "lease_lost", job_id: c.job_id }; throw e; }
    // key_unavailable ends the job refused, not failed (0117, REQ-KEY-07)
    return r.status === "refused" ? { status: "refused", job_id: c.job_id, reason } : { status: "failed", job_id: c.job_id, reason, http_status: httpStatus };
  };

  const adapter = adapterOf(c.profile.adapter);
  const url = adapter && sendUrl(adapter, c.profile.endpoint, opts);
  if (!adapter || !url) return end("invalid_request", null, adapter ? "the profile's endpoint is not on its adapter's host" : "the profile names no known adapter");
  let body: Record<string, unknown>; const warnings: string[] = []; let draft: unknown;
  try {
    const req = c.request as NeutralRequest;
    if (!isObj(req) || req.schema !== "neutral-request/v1" || req.operation !== "discovery.propose") throw new JobRefused("invalid_request", "unsupported request schema or operation");
    const max = req.limits?.max_output_tokens;
    if (typeof max !== "number" || max <= 0 || max > 32768) throw new JobRefused("invalid_request", "request limits are invalid");
    // the material as the connector sends it (connector/worker.ts materialOf): context the server could not read is left out, named
    const m = (isObj(c.material) ? c.material : {}) as { source_draft?: unknown; selected_context?: DraftRef[] };
    const ctx = Array.isArray(m.selected_context) ? m.selected_context : [];
    for (const x of ctx) if (x.content == null) warnings.push(`selected ${x.ref_type} ${x.ref_id} was not available to the server and was not sent`);
    draft = m.source_draft ?? null;
    const chat = buildChatBody(req, { source_draft: draft, selected_context: ctx.filter((x) => x.content != null) }, { kind: "lmstudio", origin: "", model: c.profile.model_id });
    const [system, user] = (chat.messages as Array<{ content: string }>).map((x) => x.content);
    body = adapter.buildBody({ model: c.profile.model_id, system, user, maxTokens: max });
  } catch (e) {
    if (e instanceof JobRefused) return end("invalid_request", null, e.message);
    throw e;
  }

  const sent = await dispatch(c, adapter, url, body, opts);
  if (!("res" in sent)) return end(sent.reason);
  const res = sent.res;
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});   // the provider's text is never read, so never stored or logged
    const s = res.status;
    return end(s === 401 ? "key_invalid" : s === 403 ? "provider_forbidden" : s === 429 ? "provider_rate_limited" : s >= 500 ? "provider_unavailable" : "provider_error", s);
  }
  let raw: unknown;
  try { raw = await res.json(); }
  catch (e) { return (e as Error)?.name === "TimeoutError" ? end("provider_timeout") : end("invalid_output", res.status, "the provider's answer is not JSON"); }

  let result: Record<string, unknown>;
  try {
    if (containsToolOutput(raw)) throw new JobRefused("tool_call_output", "the provider returned a tool or function call; inference only");
    const a = adapter.readResponse(raw);
    if (a.finishReason === "tool_use") throw new JobRefused("tool_call_output", "the provider finished with a tool call; inference only");
    if (a.text === null) throw new JobRefused("invalid_output", "the provider's answer has no text");
    const proposal = parseProposal(a.text, draft);   // the connector's own reading; the database checks again (DEC-093)
    if (a.model && a.model !== c.profile.model_id) warnings.push(`provider reported model ${a.model}, configured ${c.profile.model_id}`);
    result = { proposal, usage: a.usage, warnings,
      observed: { runtime: `cloud:${adapter.name}`, endpoint: url, model: a.model, finish_reason: a.finishReason, prompt_sha256: PROMPT_SHA256, stateless: true, tools_sent: false } };
  } catch (e) {
    if (e instanceof JobRefused && isCloudReason(e.reason)) return end(e.reason, null, e.message);
    throw e;
  }
  try {
    const r = await call<{ status: "stored"; proposal_id: string; stale_draft: boolean } | { status: "refused"; reason: string }>(db, "cloud_result",
      { p_job: c.job_id, p_claim: c.claim_id, p_result: result, p_request_id: requestId });
    return r.status === "refused" ? { status: "refused", job_id: c.job_id, reason: r.reason }
      : { status: "stored", job_id: c.job_id, proposal_id: r.proposal_id, stale_draft: r.stale_draft };
  } catch (e) {
    if (e instanceof DomainError && (e.code === "STALE" || e.code === "FORBIDDEN")) return { status: "lease_lost", job_id: c.job_id };
    // the database's own refusal of the output (its shape rule and result checks): the job ends failed with that refusal, as the
    // workstation's does; the same request id is reused, since that refusal rolled back and stored nothing
    const reason = e instanceof DomainError && e.code === "UNPROCESSABLE" ? resultRefusal(e.message) : null;
    if (reason && isCloudReason(reason)) return end(reason, null, e instanceof Error ? refusalWords(e.message) : null);
    throw e;
  }
}

/** DEC-324: the codes of fetch's cause that can only arise before any byte of the request is sent: the name did not resolve, the
 *  connection was refused, or the certificate check of the TLS handshake failed. Anything else (a reset, an abort, a connect
 *  timeout, a TLS protocol error, a refused redirect, an error with no code) is not on the list and counts (DEC-323): the rule
 *  never under-counts. */
const NOT_SENT_CODES = new Set([
  "ENOTFOUND", "EAI_AGAIN",                 // name resolution
  "ECONNREFUSED",                           // connection refused
  "DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "UNABLE_TO_DECODE_ISSUER_PUBLIC_KEY", "CERT_SIGNATURE_FAILURE", "CERT_NOT_YET_VALID",
  "CERT_HAS_EXPIRED", "ERROR_IN_CERT_NOT_BEFORE_FIELD", "ERROR_IN_CERT_NOT_AFTER_FIELD", "CERT_CHAIN_TOO_LONG", "CERT_REVOKED",
  "INVALID_CA", "PATH_LENGTH_EXCEEDED", "INVALID_PURPOSE", "CERT_UNTRUSTED", "CERT_REJECTED",
  "ERR_TLS_CERT_ALTNAME_INVALID",           // the TLS certificate check
]);
const codeOf = (v: unknown) => (v as { code?: unknown } | null)?.code;
/** Whether a fetch failure certainly sent nothing (DEC-324). A multi-address connect fails with an AggregateError whose own code is
 *  its first attempt's (Node): it is decided by its attempts, every one of which must carry a listed code; any other cause by its
 *  own code. */
export function notSent(e: unknown): boolean {
  const cause = (e as { cause?: unknown } | null)?.cause as { errors?: unknown } | undefined;
  if (cause == null) return false;
  if (Array.isArray(cause.errors)) return cause.errors.length > 0 && cause.errors.every((x) => NOT_SENT_CODES.has(codeOf(x) as string));
  return NOT_SENT_CODES.has(codeOf(cause) as string);
}

/** The one provider call. The key is asked for here and lives only in this frame and in this request's headers: when the call
 *  ends nothing refers to it. JSON body, no redirect, bounded by the timeout; a resolver that throws counts as no key. */
async function dispatch(c: ClaimedCloudJob, adapter: CloudAdapter, url: string, body: unknown, o: SendOptions): Promise<{ res: Response } | { reason: CloudFailureReason }> {
  const k = await o.resolveKey(c).catch((): KeyResolution => ({ ok: false, code: "key_unavailable" }));
  if (!k.ok) return { reason: isCloudReason(k.code) ? k.code : "key_unavailable" };
  try {
    return { res: await (o.fetchFn ?? fetch)(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(o.timeoutMs ?? SEND_TIMEOUT_MS),
      headers: { "content-type": "application/json", ...adapter.headers(k.key) }, body: JSON.stringify(body) }) };
  } catch (e) {
    return { reason: (e as Error)?.name === "TimeoutError" ? "provider_timeout" : notSent(e) ? "provider_not_reached" : "provider_unreachable" };   // the error itself is dropped
  }
}

/** The answer to a request that the database queued on a cloud profile while the server has no key-encryption key: the server can
 *  never send it, so it is claimed and ended now, before any key is read, and the answer is the job's refusal (REQ-KEY-07; ADR-010
 *  point 2; keys01-review-lows L3). The database keeps every check of the request and records the refused job as any other; the
 *  end releases the reservation, so the answer's reserved amount is read again (no server code asks for the budget by itself: F-035).
 *  This sum is a second calculation of the amount that the database calculates (request_inference). One database function for both is
 *  open for batch D1 (review of N2b, L-4).
 *  Any other request is answered as the database answered it. */
export async function answerWithoutKeks(db: SupabaseClient, r: InferenceRequestResult): Promise<InferenceRequestResult> {
  if (r.status !== "queued" || (r.request.profile as { route_class?: unknown } | null)?.route_class !== "cloud" || configuredKeks()) return r;
  await sendCloudJob(db, r.job_id, { resolveKey: async () => ({ ok: false, code: "key_unavailable" }) });
  const { data, error } = await db.from("inference_jobs").select("status, refusal_reason").eq("id", r.job_id).maybeSingle();
  if (error) throw fromPostgres(error);
  if (data?.status !== "refused") return r;   // taken by the sweep or ended otherwise: the job's own state says how
  // Read until a page is empty: the Data API caps an answer at its max-rows, and a list that is cut gives a sum that is too small.
  let sum = 0;
  for (let from = 0; ;) {
    const { data: open, error: e2 } = await db.from("allowance_reservations").select("amount_usd").eq("period", r.allowance.period).eq("status", "reserved")
      .order("id").range(from, from + 999);
    if (e2) throw fromPostgres(e2);
    if (!open?.length) break;
    sum += open.reduce((n, x) => n + Number(x.amount_usd), 0); from += open.length;
  }
  const reserved_usd = String(Number(sum.toFixed(4)));
  return { ...r, status: "refused", reason: INFERENCE_REFUSAL_CODES[data.refusal_reason as RefusalReason] ?? null, allowance: { ...r.allowance, reserved_usd } };
}

export type SweepReport = { attempted: number; outcomes: Record<string, number>; stopped_at_deadline: boolean; errors: number };

/** The cron sweep (ADR-010 point 5): queued cloud jobs, oldest first, each claimed just before it is sent; no claim once the
 *  deadline has passed (the route's maxDuration less the send timeout less 30 s). The list also holds the server's sends whose
 *  lease lapsed (0153): cloud_claim runs expire_jobs first, which requeues such a job (or ends it), so it is sent again with no
 *  other reader (REC-AUDIT-006 DB1-2). A job's database error is counted and the sweep goes on; maintenance (503) stops it. */
export async function sweepCloudJobs(db: SupabaseClient, opts: SendOptions & { deadlineMs?: number; now?: () => number; limit?: number }): Promise<SweepReport> {
  const now = opts.now ?? Date.now; const stopAt = now() + (opts.deadlineMs ?? SWEEP_DEADLINE_MS);
  const ids = await call<string[]>(db, "cloud_queued_jobs", { p_limit: opts.limit ?? 50 });
  const report: SweepReport = { attempted: 0, outcomes: {}, stopped_at_deadline: false, errors: 0 };
  for (const id of ids) {
    if (now() >= stopAt) { report.stopped_at_deadline = true; break; }
    report.attempted++;
    try {
      const o = await sendCloudJob(db, id, opts);
      const k = o.status === "failed" ? `failed:${o.reason}` : o.status;
      report.outcomes[k] = (report.outcomes[k] ?? 0) + 1;
    } catch (e) {
      if (e instanceof DomainError && e.code === "UNAVAILABLE") throw e;
      report.errors++; console.error("cloud send", id, e instanceof DomainError ? e.code : "error");   // the code only: no provider or key text
    }
  }
  return report;
}
