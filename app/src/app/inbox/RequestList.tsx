"use client";
// The approval inbox's lists (T-AGT01-03; spec REQ-INB-01 to REQ-INB-04, AC-INB-01; ADR-019 points 2 and 3; DEC-248 clause 4).
// Each request shows its kind, its subject, the reason, the result of a grant and of a decline, the raiser and its state.
// The server gives the state (request_state). This file does not compute it.
// For a gate, acceptance or override act request, the inbox links to the act's own screen. The person makes the act there: the
// inbox is a way in, not a second way to approve (REQ-INB-01). The person can also decline such a request here.
// While the module of that screen is off, not entitled or unread, the statement of that state takes the place of the link
// (REQ-MOD-04; ADR-014 point 3): the request stays in the list, and a person can still decline it.
// For the other kinds, the inbox offers grant and decline. The raiser can withdraw its own waiting request. A current GOD holder
// also sees a request that the organization owner grants (D-083): it grants it for the owner, and the inbox offers no decline. The
// server says when the holder cannot grant it (holder_may_grant): the inbox then offers no grant and says why.
// Grant, decline and withdraw use the shared action hook: busy until settled, one request id for each intent, the result read
// back from the server's answer and announced, and the page read again.
import { OWNER_ACCESS_ENDED_WAITS } from "@/ui/ownerAccessEnded";
import { useAction } from "@/ui/announce";
import type { ApiResult } from "@/ui/api";
import { when } from "@/ui/ItemList";
import { ModuleOffStatement } from "@/ui/ModuleStatement";
import { hiddenAt, type ModuleStates } from "@/domain/modules";
import type { ApprovalRequest } from "@/app/api/v1/requests/_inbox";
import { STALE_CODE_WORDS, isActKind, kindWords, stateWords } from "./words";
import { PRIMARY } from "@/ui/primary";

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

/** A refusal that tells of a newer state of the request changes what the list shows, so the page is read again (DEC-248 clause 4):
 *  412, the request is stale; 403, the rule names another person now; 404, the request is no longer this person's. */
export const requestStateMoved = (r: Pick<ApiResult, "status">) => r.status === 412 || r.status === 403 || r.status === 404;

/** For a waiting request, why no person can grant it now, else null. The rule names nobody, or it names the person who raised the
 *  request. A request of an act kind that names its raiser is not such a request: the act's own rules decide (REQ-INB-04). */
export function nobodyGrants(r: Pick<ApprovalRequest, "kind" | "state" | "granter" | "raised_by">): string | null {
  if (r.state !== "pending") return null;
  if (r.granter === null) return "Nobody can grant this request now, because the rule names no person. For example, the project has no approver. Withdraw the request, or ask the organization owner.";
  if (r.granter === r.raised_by && !isActKind(r.kind)) return "Nobody can grant this request now. The rule names you, and you raised the request. Withdraw it.";
  return null;
}

/** For a request that was declined before its act was made, the line that says both; else null. The request follows its act, and the
 *  decline record stays (DEC-573; ADR-019 point 3). Each other kind has one decision, so a granted request of it has no decline. */
export function declinedBefore(r: Pick<ApprovalRequest, "kind" | "state" | "grants">): string | null {
  const decline = r.state === "granted" && isActKind(r.kind) ? r.grants.find((g) => g.decision === "declined") : undefined;
  return decline ? `This request was declined on ${when(decline.at)}. The act was made after that, so the request is granted.` : null;
}

/** The subject as name and value lines: what the request is about, as the agent raised it. */
const subjectLines = (s: Record<string, unknown>) =>
  Object.entries(s).map(([k, v]) => <li key={k}><code>{k}</code>: <code>{typeof v === "string" ? v : JSON.stringify(v)}</code></li>);

/** `inbox`: the requests the actor grants or declines. `raised`: the requests the actor raised. `states`: the module states that the
 *  page read. `waits`: the reader is the organization owner whose access ended, who reads the requests of the owner place and acts on none. */
export function RequestList({ requests, list, states, waits = false }: { requests: ApprovalRequest[]; list: "inbox" | "raised"; states: ModuleStates; waits?: boolean }) {
  const { run, region, busy } = useAction({ lead: "Not done: " });
  if (requests.length === 0) return <p>{list === "inbox" ? "No request waits for you." : "You raised no request."}</p>;
  const acts = list === "inbox" && !waits;   // the controls of the inbox
  // a request that the organization owner raised: a holder does not grant it for the owner
  const ownersOwn = (r: ApprovalRequest) => r.as_holder === true && r.holder_may_grant === false;
  // why the screen of a request's act is not offered; null when it is, or when the request has no such screen
  const actHidden = (r: ApprovalRequest) => { const to = isActKind(r.kind) ? actScreen(r) : null; return to ? hiddenAt(states, to) : null; };
  // the inbox's primary action is the way in of the first waiting request that this person can grant: the grant control, or the
  // link to the act's screen
  const first = acts ? requests.find((r) => r.state === "pending" && !ownersOwn(r) && !actHidden(r))?.id : undefined;
  const primary = (id: string) => (id === first ? PRIMARY : {});
  return (
    <div>
      {list === "inbox" && waits ? <p data-owner-waits>{OWNER_ACCESS_ENDED_WAITS}</p> : null}
      <ul data-requests={list}>{requests.map((r) => {
        const act = isActKind(r.kind) ? actScreen(r) : null;
        const hidden = actHidden(r);
        const waiting = r.state === "pending";
        // the request takes a decline and a withdrawal: it waits, or it is stale only while nobody can approve its act
        const waitsForAct = r.stale_code === "agent:request_not_approvable_now"; const open = waiting || waitsForAct;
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
            {acts && waiting && isActKind(r.kind) && (hidden ? <ModuleOffStatement hidden={hidden} /> : act
              ? <>{" "}<a href={act} {...about} {...primary(r.id)}>Open the act&apos;s own screen</a></>
              : <p>The act&apos;s own screen is not available to you here.</p>)}
            {acts && waiting && !isActKind(r.kind) && !ownersOwn(r) && <>{" "}
              <button disabled={busy} {...about} {...primary(r.id)} onClick={() => void run({ url: `/api/v1/requests/${r.id}/grant`, body: {} },
                (x) => doneWords(x, `Granted. ${r.if_granted}`), { refreshAfter: requestStateMoved })}>Grant this request</button></>}
            {acts && waiting && ownersOwn(r) && <p>The organization owner raised this request, so you cannot grant it for the owner. Only the owner withdraws it.</p>}
            {acts && waiting && r.as_holder && !ownersOwn(r) && <p>You act for the organization owner here. You grant this request for the owner. For a gate request, you record the owner&apos;s verdict on its own screen. The record names the owner and you. Only the owner declines the request.</p>}
            {acts && open && !r.as_holder && <>{" "}
              <button disabled={busy} {...about} onClick={() => void run({ url: `/api/v1/requests/${r.id}/decline`, body: {} },
                (x) => doneWords(x, `Declined. ${r.if_declined}`), { refreshAfter: requestStateMoved })}>Decline this request</button></>}
            {list === "raised" && open && <>{" "}
              <button disabled={busy} {...about} onClick={() => void run({ url: `/api/v1/requests/${r.id}/withdrawal`, body: {} },
                (x) => doneWords(x, "The request is withdrawn."))}>Withdraw this request</button></>}
            {list === "raised" && nobodyGrants(r) && <p>{nobodyGrants(r)}</p>}
            {declinedBefore(r) && <p>{declinedBefore(r)}</p>}
            {r.state === "stale" && <p>{r.stale_code && <>{STALE_CODE_WORDS[r.stale_code]} (<code>{r.stale_code}</code>) </>}{!waitsForAct && "Nobody can grant a stale request. The raiser raises a new request for the subject as it is now."}</p>}
          </li>);
      })}</ul>
      {region}
    </div>
  );
}
