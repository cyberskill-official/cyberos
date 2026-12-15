"use client";
// The approval inbox's lists (T-AGT01-03; spec REQ-INB-01 to REQ-INB-04, AC-INB-01; ADR-019 points 2 and 3; DEC-248 clause 4).
// Each request shows its kind, its subject, the reason, the result of a grant and of a decline, the raiser and its state.
// The server gives the state (request_state). This file does not compute it.
// For a gate, acceptance or override act request, the inbox links to the act's own screen. The person makes the act there: the
// inbox is a way in, not a second way to approve (REQ-INB-01). The person can also decline such a request here.
// For the other kinds, the inbox offers grant and decline. The raiser can withdraw its own waiting request. A current GOD holder
// also sees a request that the organization owner grants (D-083): it grants it for the owner, and the inbox offers no decline.
// Grant, decline and withdraw use the shared action hook: busy until settled, one request id for each intent, the result read
// back from the server's answer and announced, and the page read again.
import { useAction } from "@/ui/announce";
import type { ApiResult } from "@/ui/api";
import { when } from "@/ui/ItemList";
import type { ApprovalRequest } from "@/app/api/v1/requests/_inbox";
import { isActKind, kindWords, stateWords } from "./words";

/** The screen where the person makes the act of an act kind, or null when the request does not name one. */
export function actScreen(r: Pick<ApprovalRequest, "kind" | "project_id" | "subject" | "package_id" | "delivery_id">): string | null {
  const id = (k: string) => (typeof r.subject[k] === "string" ? (r.subject[k] as string) : null);
  if (r.kind === "god_act") return id("act") ? `/god/acts/${id("act")}` : null;
  if (!r.project_id || !r.package_id) return null;
  if (r.kind === "gate1") return id("revision") ? `/projects/${r.project_id}/packages/${r.package_id}/revisions/${id("revision")}` : null;
  if ((r.kind === "gate2" || r.kind === "acceptance") && r.delivery_id) return `/projects/${r.project_id}/packages/${r.package_id}/deliveries/${r.delivery_id}`;
  return null;
}

/** The message for a settled grant, decline or withdrawal, from the server's answer (DEC-248 clause 4). The server answers
 *  `unchanged` when the request closed or became stale after the page was read: the message then gives the state it has now. */
export function doneWords(r: ApiResult, done: string): string {
  const body = r.data as { status?: string; request?: { state?: ApprovalRequest["state"] } } | null;
  if (body?.status === "unchanged" && body.request?.state) return `Nothing changed. The request is now: ${stateWords(body.request.state)}.`;
  return done;
}

/** The subject as name and value lines: what the request is about, as the agent raised it. */
const subjectLines = (s: Record<string, unknown>) =>
  Object.entries(s).map(([k, v]) => <li key={k}><code>{k}</code>: <code>{typeof v === "string" ? v : JSON.stringify(v)}</code></li>);

/** `inbox`: the requests the actor grants or declines. `raised`: the requests the actor raised. */
export function RequestList({ requests, list }: { requests: ApprovalRequest[]; list: "inbox" | "raised" }) {
  const { run, region, busy } = useAction({ lead: "Not done: " });
  if (requests.length === 0) return <p>{list === "inbox" ? "No request waits for you." : "You raised no request."}</p>;
  // the inbox's primary action is the way in of the first waiting request: the grant control, or the link to the act's screen
  const first = list === "inbox" ? requests.find((r) => r.state === "pending")?.id : undefined;
  const primary = (id: string) => (id === first ? { className: "cs-button", "data-variant": "primary", "data-primary-action": true } : {});
  return (
    <div>
      <ul data-requests={list}>{requests.map((r) => {
        const act = isActKind(r.kind) ? actScreen(r) : null;
        const waiting = r.state === "pending";
        // each control names its request for a screen reader: the kind line is its description (WCAG 2.4.6)
        const about = { "aria-describedby": `request-${list}-${r.id}` };
        return (
          <li key={r.id} data-request-kind={r.kind} data-request-state={r.state}>
            <span id={`request-${list}-${r.id}`}><strong>{kindWords(r.kind)}</strong>: {stateWords(r.state)}
              {r.closed_at ? ` ${when(r.closed_at)}` : ""}</span>
            <p>Raised by {r.raised_by_name ?? "an agent or a person"}, {when(r.raised_at)}. Why: {r.reason}</p>
            <p>If it is granted: {r.if_granted}</p>
            <p>If it is declined: {r.if_declined}</p>
            <details><summary>Subject</summary><ul>{subjectLines(r.subject)}</ul><p>Digest: <code>{r.subject_sha256}</code></p></details>
            {list === "inbox" && waiting && isActKind(r.kind) && (act
              ? <>{" "}<a href={act} {...about} {...primary(r.id)}>Open the act&apos;s own screen</a></>
              : <p>The act&apos;s own screen is not available to you here.</p>)}
            {list === "inbox" && waiting && !isActKind(r.kind) && <>{" "}
              <button disabled={busy} {...about} {...primary(r.id)} onClick={() => void run({ url: `/api/v1/requests/${r.id}/grant`, body: {} },
                (x) => doneWords(x, `Granted. ${r.if_granted}`))}>Grant this request</button></>}
            {list === "inbox" && waiting && r.as_holder && <p>You act for the organization owner here. You grant this request for the owner. For a gate request, you record the owner&apos;s verdict on its own screen. The record names the owner and you. Only the owner declines the request.</p>}
            {list === "inbox" && waiting && !r.as_holder && <>{" "}
              <button disabled={busy} {...about} onClick={() => void run({ url: `/api/v1/requests/${r.id}/decline`, body: {} },
                (x) => doneWords(x, `Declined. ${r.if_declined}`))}>Decline this request</button></>}
            {list === "raised" && waiting && <>{" "}
              <button disabled={busy} {...about} onClick={() => void run({ url: `/api/v1/requests/${r.id}/withdrawal`, body: {} },
                (x) => doneWords(x, "The request is withdrawn."))}>Withdraw this request</button></>}
            {r.state === "stale" && <p>Nobody can grant a stale request. The raiser raises a new request for the subject as it is now.</p>}
          </li>);
      })}</ul>
      {region}
    </div>
  );
}
