// REC-AUDIT-004 F-056: composing an AI request on a 401/403/422/500 response dereferenced result.allowance on the error body
// and crashed the discovery screen, losing unsaved text (REQ-J02-04, spec section 13 row 1). The response is now classified
// first; only a captured-request body is rendered as a result, every other response is a message and the screen stays.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { composeOutcome } from "@/ui/outcomes";
import { refusal } from "@/ui/refusal";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const kept = " Your text is still here.";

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
    // refusals are worded by the refusal module (T-PILOT01-09, AC-55): what to do in one sentence, the code in the detail
    const forbidden = { ok: false, status: 403, data: { error: "FORBIDDEN", message: "FORBIDDEN" } };
    expect(composeOutcome(forbidden)).toEqual({ kind: "message", message: refusal(forbidden, "Not sent: ", kept) });
    const idle = { ok: false, status: 401, data: { error: "UNAUTHENTICATED", message: "session idle" } };
    const o = composeOutcome(idle);
    expect(o).toEqual({ kind: "message", message: refusal(idle, "Not sent: ", kept) });
    expect(renderToStaticMarkup(o.kind === "message" ? (o.message as ReactElement) : (null as never)))
      .toMatch(/^Not sent: Your session has ended; sign in again and repeat the action\. Your text is still here\. <details><summary>Details<\/summary><code>UNAUTHENTICATED \(401\): session idle<\/code><\/details>$/);
    expect(composeOutcome({ ok: false, status: 500, data: null })).toEqual({ kind: "message", message: refusal({ ok: false, status: 500, data: null }, "Not sent: ", kept) });
    expect(composeOutcome({ ok: true, status: 200, data: { unexpected: true } }).kind).toBe("message");
    expect(composeOutcome(null)).toEqual({ kind: "message", message: refusal(null, "Not sent: ", kept) });
  });
});
