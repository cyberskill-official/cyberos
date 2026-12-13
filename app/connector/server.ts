// Client for the SDD server's connector endpoints (architecture section 7; ADR-003): pair, claim, renew, result, fail; and for an agent
// identity's connector the subject digest and the proposal of its queuing GOD act (T-GOD02-05, ADR-016 point 1a). Outbound HTTPS
// only; the bearer (a device token or a service credential) is read from the protected store by the caller and never logged.

export class DeviceRefused extends Error {}       // 401/403: unknown, revoked or no longer admitted — on a claim: stop and re-pair;
                                                  // on a call about one held job (also a membership that ended): that job ends
export class LeaseLost extends Error {}           // 412: the lease or the job lapsed, or another device holds it
export class ServerError extends Error {
  readonly status: number; readonly serverMessage: string;     // serverMessage: the server's own message, without the path
  constructor(status: number, message: string, serverMessage = "") { super(message); this.status = status; this.serverMessage = serverMessage; }
}

/** A device's claim carries `material`; an agent identity's carries the material's exact JSON text as `material_text` with its
 *  `material_sha256`, which the worker checks before it reads the text (T-GOD02-05). */
export type Claimed = { status: "claimed"; job_id: string; claim_id: string; attempt?: number; lease_seconds: number; expires_in_seconds: number; request: unknown; request_sha256: string;
  material?: unknown; material_text?: string; material_sha256?: string | null; assurance?: unknown };
/** The proposal of a GOD act, as POST /api/v1/god/acts takes it (the direction token travels only in this body, never in a URL). */
export type ActProposal = { operation: string; ruleCodes: string[]; subjectKind: string; subjectId: string; subjectSha256: string; args: Record<string, unknown>;
  directionToken?: string; sessionId?: string; requestId: string };
export type ActAnswer = { status: "proposed" | "applied"; act_id: string; statement_sha256?: string; result?: { status?: string; job_id?: string; reason?: unknown } };
export type ClaimResponse = Claimed | { status: "busy" | "none" };

export type ServerClient = {
  pair(code: string, deviceName: string): Promise<{ device_id: string; device_token: string }>;
  claim(): Promise<ClaimResponse>;
  renew(jobId: string, claimId: string): Promise<void>;
  /** "refused": the request no longer meets its creation conditions (AI paused, profile disabled or deselected; REQ-AI-13): the
   *  server ended it and stored nothing. Final, never retried. */
  result(jobId: string, claimId: string, body: Record<string, unknown>, requestId: string): Promise<{ status: "stored"; proposal_id: string; stale_draft: boolean } | { status: "refused"; reason: string }>;
  fail(jobId: string, claimId: string, reason: string, detail: string, requestId: string): Promise<{ status: "failed" }>;
  /** The subject digest a GOD act names: for queue_inference, that of its inputs with the conversation. For queue_inference the
   *  server also says if the job needs an attested workstation (`needs_attestation`). */
  subjectDigest(kind: string, id: string, operation: string, args: Record<string, unknown>): Promise<{ subject_sha256: string; needs_attestation?: boolean }>;
  proposeAct(p: ActProposal): Promise<ActAnswer>;
};

/** The rule code each queuing act names. The identity is no member of the project. The act sets the membership rule aside for this
 *  one request (ADR-016 point 1a). */
export const QUEUE_RULE_CODES = ["C-06-membership"] as const;
/** The rule code a queuing act also names when the server says that the job needs an attested workstation. No attestation covers
 *  an identity. The act sets the refusal aside, and the claim filter of the same rule too: this identity's connector may claim the
 *  job, which then runs with no attestation (ADR-016 point 1a; T-GOD03-05). The server decides the need with the same rule as the
 *  refusal and the claim (identity_job_unattested). */
export const QUEUE_UNATTESTED_CODE = "inference:identity_unattested";
/** The lines the `queue` command logs for its answer. A job that needs an attested workstation gets one more line. For an act
 *  that waits for approval, that line starts with "When the act is applied: ". */
export function queueLogLines(r: ActAnswer & { ruleCodes: string[] }): string[] {
  const lines = [r.status === "applied" ? `GOD act ${r.act_id} applied: job ${r.result?.job_id ?? "none"} ${r.result?.status ?? ""}`.trim()
    : `GOD act ${r.act_id} proposed; it waits for the approval of the person directing this session (statement ${r.statement_sha256})`];
  if (r.ruleCodes.includes(QUEUE_UNATTESTED_CODE)) {
    lines.push(`${r.status === "applied" ? "" : "When the act is applied: "}The job needs an attested workstation. No attestation covers this identity. The act names ${QUEUE_UNATTESTED_CODE}, so this connector may claim the job. The job then runs with no attestation.`);
  }
  return lines;
}
/** The server refused the GOD act itself (its proposal or its digest), with the server's own message. */
export class ActRefused extends Error {}

/** `queue`: one queue_inference act for the one request the configuration names, one act per call. Its inputs carry the request
 *  id of this call as p_queue_request_id, and the same id is the proposal's own request id. A directed identity passes the
 *  direction token and session id its person gave it; an unattended identity passes neither, and its act applies at once. The
 *  answer gives the rule codes the act names. */
export async function queueAct(server: ServerClient, request: { conversation: string; profile: string; operation: string; promptVersion: string },
  requestId: string, direction?: { token: string; sessionId: string }): Promise<ActAnswer & { ruleCodes: string[] }> {
  const args = { p_profile: request.profile, p_operation: request.operation, p_prompt_version: request.promptVersion, p_queue_request_id: requestId };
  try {
    const { subject_sha256, needs_attestation } = await server.subjectDigest("conversations", request.conversation, "queue_inference", args);
    const ruleCodes: string[] = needs_attestation === true ? [...QUEUE_RULE_CODES, QUEUE_UNATTESTED_CODE] : [...QUEUE_RULE_CODES];
    const answer = await server.proposeAct({ operation: "queue_inference", ruleCodes, subjectKind: "conversations", subjectId: request.conversation,
      subjectSha256: subject_sha256, args, ...(direction ? { directionToken: direction.token, sessionId: direction.sessionId } : {}), requestId });
    return { ...answer, ruleCodes };
  } catch (e) {
    if (e instanceof DeviceRefused || e instanceof ServerError) throw new ActRefused(`the server refused the GOD act: ${e instanceof ServerError ? e.serverMessage || e.message : e.message}`);
    throw e;
  }
}

export function serverClient(origin: string, token: () => Promise<string | null>, fetchFn: typeof fetch = fetch): ServerClient {
  async function send<T>(method: "GET" | "POST", path: string, body: unknown, auth = true): Promise<T> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (auth) {
      const t = await token();
      if (!t) throw new DeviceRefused("this workstation is not paired (no device token or service credential in the protected store)");
      headers.authorization = `Bearer ${t}`;
    }
    const res = await fetchFn(origin + path, { method, redirect: "error", headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (res.status === 401 || res.status === 403) throw new DeviceRefused(`server refused the device (${res.status} ${String(data.message ?? data.error ?? "")})`.trim());
    if (res.status === 412) throw new LeaseLost(String(data.message ?? "lease not held"));
    if (!res.ok) throw new ServerError(res.status, `${path} answered ${res.status} ${String(data.error ?? "")} ${String(data.message ?? "")}`.trim(), String(data.message ?? ""));
    return data as T;
  }
  const post = <T>(path: string, body: unknown, auth = true) => send<T>("POST", path, body, auth);
  return {
    pair: (code, deviceName) => post("/api/v1/connector/pair", { code, deviceName }, false),
    claim: () => post("/api/v1/connector/claim", undefined),
    renew: async (jobId, claimId) => { await post(`/api/v1/connector/jobs/${jobId}/renew`, { claimId }); },
    result: (jobId, claimId, body, requestId) => post(`/api/v1/connector/jobs/${jobId}/result`, { ...body, claimId, requestId }),
    fail: (jobId, claimId, reason, detail, requestId) => post(`/api/v1/connector/jobs/${jobId}/fail`, { claimId, reason, detail, requestId }),
    subjectDigest: (kind, id, operation, args) => send("GET",
      `/api/v1/god/subjects/${encodeURIComponent(kind)}/${encodeURIComponent(id)}?operation=${encodeURIComponent(operation)}&args=${encodeURIComponent(JSON.stringify(args))}`, undefined),
    proposeAct: (p) => post("/api/v1/god/acts", p),
  };
}
