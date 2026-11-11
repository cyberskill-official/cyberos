// Client for the SDD server's connector endpoints (architecture §7; ADR-003): pair, claim, renew, result, fail. Outbound HTTPS
// only; the bearer device token is read from the protected store by the caller and never logged.

export class DeviceRefused extends Error {}       // 401/403: unknown, revoked or no longer admitted — on a claim: stop and re-pair;
                                                  // on a call about one held job (also a membership that ended): that job ends
export class LeaseLost extends Error {}           // 412: the lease or the job lapsed, or another device holds it
export class ServerError extends Error {
  readonly status: number; readonly serverMessage: string;     // serverMessage: the server's own message, without the path
  constructor(status: number, message: string, serverMessage = "") { super(message); this.status = status; this.serverMessage = serverMessage; }
}

export type Claimed = { status: "claimed"; job_id: string; claim_id: string; attempt?: number; lease_seconds: number; expires_in_seconds: number; request: unknown; request_sha256: string; material: unknown; assurance?: unknown };
export type ClaimResponse = Claimed | { status: "busy" | "none" };

export type ServerClient = {
  pair(code: string, deviceName: string): Promise<{ device_id: string; device_token: string }>;
  claim(): Promise<ClaimResponse>;
  renew(jobId: string, claimId: string): Promise<void>;
  /** "refused": the request no longer meets its creation conditions (AI paused, profile disabled or deselected; REQ-AI-13): the
   *  server ended it and stored nothing. Final, never retried. */
  result(jobId: string, claimId: string, body: Record<string, unknown>, requestId: string): Promise<{ status: "stored"; proposal_id: string; stale_draft: boolean } | { status: "refused"; reason: string }>;
  fail(jobId: string, claimId: string, reason: string, detail: string, requestId: string): Promise<{ status: "failed" }>;
};

export function serverClient(origin: string, token: () => Promise<string | null>, fetchFn: typeof fetch = fetch): ServerClient {
  async function post<T>(path: string, body: unknown, auth = true): Promise<T> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (auth) {
      const t = await token();
      if (!t) throw new DeviceRefused("this workstation is not paired (no device token in the protected store)");
      headers.authorization = `Bearer ${t}`;
    }
    const res = await fetchFn(origin + path, { method: "POST", redirect: "error", headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (res.status === 401 || res.status === 403) throw new DeviceRefused(`server refused the device (${res.status} ${String(data.message ?? data.error ?? "")})`.trim());
    if (res.status === 412) throw new LeaseLost(String(data.message ?? "lease not held"));
    if (!res.ok) throw new ServerError(res.status, `${path} answered ${res.status} ${String(data.error ?? "")} ${String(data.message ?? "")}`.trim(), String(data.message ?? ""));
    return data as T;
  }
  return {
    pair: (code, deviceName) => post("/api/v1/connector/pair", { code, deviceName }, false),
    claim: () => post("/api/v1/connector/claim", undefined),
    renew: async (jobId, claimId) => { await post(`/api/v1/connector/jobs/${jobId}/renew`, { claimId }); },
    result: (jobId, claimId, body, requestId) => post(`/api/v1/connector/jobs/${jobId}/result`, { ...body, claimId, requestId }),
    fail: (jobId, claimId, reason, detail, requestId) => post(`/api/v1/connector/jobs/${jobId}/fail`, { claimId, reason, detail, requestId }),
  };
}
