// REC-AUDIT-004 F-056: composing an AI request on a 401/403/422/500 response dereferenced result.allowance on the error body
// and crashed the discovery screen, losing unsaved text (REQ-J02-04, spec section 13 row 1). The response is now classified
// first; only a captured-request body is rendered as a result, every other response is a message and the screen stays.
import { describe, it, expect } from "vitest";
import { composeOutcome } from "@/ui/outcomes";

const captured = { status: "refused", reason: "profile_unavailable", job_id: "j", request: {}, request_sha256: "a".repeat(64),
  allowance: { cap_usd: "0", reset_period: "month", period: "2026-10", reserved_usd: "0", settled_usd: "0" } };

describe("composing an AI request never renders an error body as a result (audit4-F056)", () => {
  it("a captured request (202, 402, 423) is a result", () => {
    expect(composeOutcome({ ok: false, status: 423, data: captured })).toEqual({ kind: "result", result: captured });
    expect(composeOutcome({ ok: true, status: 202, data: { ...captured, status: "queued" } }).kind).toBe("result");
  });
  it("409 is the one-in-flight message", () => {
    expect(composeOutcome({ ok: false, status: 409, data: { error: "CONFLICT" } })).toEqual({ kind: "message", message: "An AI request for this conversation is already waiting or running." });
  });
  it("401, 403, 422, 500 and a non-JSON or network failure are messages, never results", () => {
    expect(composeOutcome({ ok: false, status: 403, data: { error: "FORBIDDEN", message: "FORBIDDEN" } })).toEqual({ kind: "message", message: "Not sent (403): FORBIDDEN" });
    expect(composeOutcome({ ok: false, status: 401, data: { error: "UNAUTHENTICATED", message: "session idle" } })).toEqual({ kind: "message", message: "Not sent (401): session idle — sign in again; your text is still here" });
    expect(composeOutcome({ ok: false, status: 500, data: null })).toEqual({ kind: "message", message: "Not sent (500): no response" });
    expect(composeOutcome({ ok: true, status: 200, data: { unexpected: true } }).kind).toBe("message");
    expect(composeOutcome(null)).toEqual({ kind: "message", message: "Not sent: network error; your text is still here" });
  });
});
