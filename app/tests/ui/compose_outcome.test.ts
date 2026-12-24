// REC-AUDIT-004 F-056: composing an AI request on a 401/403/422/500 response dereferenced result.allowance on the error body
// and crashed the discovery screen, losing unsaved text (REQ-J02-04, spec section 13 row 1). The response is now classified
// first; only a captured-request body is rendered as a result, every other response is a message and the screen stays.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));   // the section uses the shared action hook (REC-AUDIT-006 UI-1)
import { allowanceWords, composeOutcome } from "@/ui/outcomes";
import { ContextAndRequest } from "@/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest";
import { ENDED_TEXT_KEPT, refusal } from "@/ui/refusal";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const kept = " Your text is still here.";

const captured = { status: "refused", reason: "sdd:profile_unavailable", job_id: "j", request: {}, request_sha256: "a".repeat(64),
  allowance: { cap_usd: "0", reset_period: "month", period: "2026-10", reserved_usd: "0", settled_usd: "0" } };

describe("the budget sentence names the runners' spending of the period (REQ-RUN-04; review of 64814ecab, M7)", () => {
  it("with runner_usd it names it; a result stored before the runners migration has none and is worded as before", () => {
    expect(allowanceWords({ ...captured.allowance, cap_usd: "50", reserved_usd: "1", settled_usd: "2", runner_usd: "40" }))
      .toBe("Cap USD 50, resets month; reserved USD 1, settled USD 2, runners USD 40 this period.");
    expect(allowanceWords(captured.allowance)).toBe("Cap USD 0, resets month; reserved USD 0, settled USD 0 this period.");
  });
});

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
    expect(o).toEqual({ kind: "message", message: refusal(idle, "Not sent: ", "", { ended: ENDED_TEXT_KEPT }) });
    expect(renderToStaticMarkup(o.kind === "message" ? (o.message as ReactElement) : (null as never)))
      .toMatch(/^Not sent: Session idle; sign in again in another tab, then press the button again\. What you typed stays here\. In the application for macOS or iOS, copy your text, then reload this page or open another page, and sign in again\. <details data-refusal=""><summary>Details<\/summary><code>UNAUTHENTICATED \(401\): session idle<\/code><\/details>$/);
    expect(composeOutcome({ ok: false, status: 500, data: null })).toEqual({ kind: "message", message: refusal({ ok: false, status: 500, data: null }, "Not sent: ", kept) });
    expect(composeOutcome({ ok: true, status: 200, data: { unexpected: true } }).kind).toBe("message");
    expect(composeOutcome(null)).toEqual({ kind: "message", message: refusal(null, "Not sent: ", kept) });
  });
});

// REC-AUDIT-005 db-discovery-ai-2#3 (REQ-J02-03, AC-05): the button said "inspect before anything is sent", but the request is
// queued at the click and a connected workstation can take it at once; nothing is held back for inspection. The label and the
// announcement say what happens; the captured request is still shown.
describe("the AI request button and its announcement say the request is sent", () => {
  it("the label names sending to the workstation; the announcement follows the result's status", () => {
    const html = renderToStaticMarkup(createElement(ContextAndRequest, { conversationId: "c1", draftId: "d1" }));
    expect(html).toContain("<button>Send AI request to your workstation (the exact request is shown below)</button>");
    expect(html).not.toMatch(/inspect before anything is sent/i);
    const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "discovery", "[conversationId]", "ContextAndRequest.tsx"), "utf8");
    expect(src).toContain(`s.say(o.result.status === "queued" ? "AI request sent: queued; the exact request is shown below." : "AI request not sent; the request it would have sent is shown below.");`);
    expect(src).not.toContain("AI request composed");
  });
});
