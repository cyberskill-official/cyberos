"use client";
// Selected context picker (only this project's references; REQ-AI-06) and the inspectable outbound request
// (REQ-J02-03): the exact neutral request is shown with its hash, together with cap/reset and the refusal reason (§13).
// Once queued, the job is followed (T-AIPORT01-04, spec §13 "device asleep"): waiting, running, or an explicit "unavailable" with
// its reason while no paired workstation is connected — never sent elsewhere — and failed/expired with the reason, or refused in
// plain words when a pause or a profile change ended it (REQ-AI-13); it can be cancelled; manual editing stays available throughout.
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AvailabilityEvent, InferenceRequestResult, JobView, RefusalReason } from "@/domain/inference";
import type { FailureReason } from "@/domain/connector";
import type { CloudFailureReason } from "@/domain/providers";
import type { RefType } from "@/domain/valueSets";
import { api } from "@/ui/api";
import { focusLost, useAction } from "@/ui/announce";
import { aiNextStep, aiRefusalText, allowanceWords, applyRemoval, composeOutcome, fullStop, inferenceSettled, noAnswer, readAnswer, refusalPausedReason, type Resp } from "@/ui/outcomes";
import { ENDED_RELOAD, ENDED_TEXT_KEPT, RESULT_UNKNOWN_RELOAD, refusal, resultUnknown } from "@/ui/refusal";
import { sha } from "@/ui/Panel";

// Every call goes through api(), which never rejects: no answer is a result with status 0 (REC-AUDIT-004 F-061, REC-AUDIT-005 H12).
const call = (url: string): Promise<Resp> => api(url);   // the reads; every write goes through the hook's send

const FINAL: readonly JobView["state"][] = ["completed", "failed", "expired", "cancelled", "refused"];
/** The job state to show after a read (L-10): a non-final state of the same job never replaces a final one — a poll sent before the
 *  cancel and answered after the re-read would put the Cancel button back and re-announce "waiting". */
export const nextJob = (current: JobView | null, read: JobView): JobView =>
  current && current.job_id === read.job_id && FINAL.includes(current.state) && !FINAL.includes(read.state) ? current : read;
/** The shown job as the server shows a cancelled one (L-9, L-11): no reason, no failure, so no earlier "waiting" reason is left. */
export const asCancelled = (cur: JobView | null): JobView | null => (cur ? { ...cur, state: "cancelled", status: "cancelled", reason: null, failure: null } : cur);

/** How the screen's job state is set: a React state updater. The component passes its setJob unchanged, so the rules above are
 *  applied here and tested through the updaters themselves (review L-12). */
type SetJob = (u: (cur: JobView | null) => JobView | null) => void;

/** The section's sentence when the page could not read the selections. */
export const UNREAD_SELECTIONS = <><strong>The selected context could not be loaded</strong>, so it is not shown here and no AI request can be composed. Reload the page to try again; everything else on this screen still works.</>;

/** Why a followed request ended refused, in plain words (REQ-AI-13, REQ-UI-02: no code on screen). A request is refused after it
 *  was sent when AI is paused or its profile is disabled or deselected; nothing is proposed and a new request is needed. */
const REFUSED: Record<RefusalReason, string> = {
  paused: "AI assistance was paused for this project, so nothing was proposed; send a new request once it is resumed",
  profile_unavailable: "its AI profile is no longer enabled or selected for this project, so nothing was proposed; send a new request when a profile is available",
  cap: "the shared allowance cap would be exceeded, so nothing was proposed; wait for the next period, or ask the organization owner for a larger allowance",
  requester_not_member: "you are no longer an admitted member of this project, so nothing was proposed; the approver of the project can add you again",
  holding_revoked: "the rule-override right under which this request was queued was taken back, so nothing was proposed; a current holder can make the request again",
  key_unavailable: "no usable AI key is saved for its profile (none was saved, or it was removed or replaced), so nothing was proposed; manual work continues, and a new request uses the key saved now",
  key_invalid: "the AI provider did not accept the key saved for its profile, so nothing was proposed; its owner replaces or removes it, and manual work continues",
};
export const refusedText = (reason: string | null): string => REFUSED[reason as RefusalReason] ?? "it was refused, so nothing was proposed";

/** Why a followed request ended failed, in plain words (REQ-UI-02, REQ-UI-05 (4): no code and no tier on screen; review M-1 of N2b).
 *  A connector raises the codes of FAILURE_REASONS: the connector of a workstation or of a service identity (connector_fail). The
 *  server raises the codes of CLOUD_FAILURE_REASONS when it sends a cloud request (cloud_fail). Three codes come from both, so their
 *  words are true for both. The two key codes use their words in REFUSED. Each sentence says what failed and what the person can do;
 *  the code and the text that the connector or the provider gave stay in the "reason given" detail. */
const FAILED: Record<Exclude<FailureReason | CloudFailureReason, keyof typeof REFUSED>, string> = {
  tool_call_output: "the AI answered with a tool call, which is not permitted, so nothing was proposed; send a new request",
  invalid_request: "the request could not be sent in the form it had, so nothing was proposed; send a new request, and if it fails again, the organization owner checks the AI profile, or the person who set up the connector checks the connector",
  invalid_output: "the AI answer did not have the form of a proposal, so nothing was proposed; send a new request",
  endpoint_refused: "the connector stopped the request, because the AI runtime tried to send it to an address that is not permitted; the person who set up the connector checks the runtime, then a new request can be sent",
  runtime_error: "the AI runtime or the connector that took the request reported an error, so nothing was proposed; the person who set up the connector checks the runtime and its access token, then a new request can be sent",
  runtime_unavailable: "the AI runtime did not answer or could not do the work, so nothing was proposed; the person who set up the connector checks that the runtime and the model are started, then a new request can be sent",
  route_not_local: "the AI model is not on the machine of the connector, or it runs on another machine, so the request was not sent to it; the person who set up the connector installs the model there, then a new request can be sent",
  capability_missing: "the AI runtime of the connector does not show a capability that this request needs, so nothing was proposed; the person who set up the connector sets a model that has it, then a new request can be sent",
  // a workstation's words; a service identity's job takes ASSURANCE_IDENTITY (failedText), because no attestation covers an identity
  assurance_unmet: "the connector does not have the assurance level that this request needs, so nothing was proposed; the person who set up the connector corrects its checks or confirms the workstation (attestation), then a new request can be sent",
  provider_forbidden: "the AI provider did not permit the request, so nothing was proposed; the owner of the key checks what the key permits",
  provider_rate_limited: "the AI provider asked for fewer requests, so nothing was proposed; wait a short time, then send a new request",
  provider_unavailable: "the AI provider was not available, so nothing was proposed; send a new request later",
  provider_error: "the AI provider answered with an error, so nothing was proposed; send a new request",
  provider_timeout: "the AI provider did not answer in time, so nothing was proposed; send a new request",
  provider_unreachable: "the request to the AI provider ended without an answer, so nothing was proposed; send a new request",
  provider_not_reached: "the AI provider could not be reached, so nothing was sent; send a new request later, and if it fails again, the organization owner checks the address of the AI profile",
};
/** The interruptions of a followed request, in plain words (REQ-UI-02: no code on screen; the events of AVAILABILITY_EVENTS). Only
 *  expire_jobs writes them, for a job held by a workstation, a service identity or the server, so no sentence names the holder. */
const INTERRUPTION: Record<AvailabilityEvent, string> = {
  lease_lapsed: "the work on the request stopped without a result, and the request went back to the queue",
  lease_lapsed_used_act: "the work on the request stopped without a result, and the request ended, because its permission can be used only once",
  expired_waiting: "the request expired before the work on it started",
  expired_running: "the request expired before the work on it was complete",
};
export const interruptionText = (event: string): string => INTERRUPTION[event as AvailabilityEvent] ?? "the request was interrupted";
/** assurance_unmet for a job of a service identity. Its claim carries no attestation (connector_claim(p_actor)), and a failed check gives
 *  its connector the lowest level, so its person corrects the checks. A profile that needs an attested workstation never runs on an
 *  identity (god.ts, inference:identity_unattested). Then a member sends the request: any admitted member can use a profile that is
 *  enabled and selected for the project (create_inference_request), and the claim of that member's workstation carries its
 *  attestation (connector_claim by device token). No sentence tells a person to lower a level. */
const ASSURANCE_IDENTITY = "the connector of the service identity does not have the assurance level that this request needs, so nothing was proposed; the person who set up the connector corrects its checks, then a new request can be sent; if the AI profile needs an attested workstation, a member sends the request from a workstation";
/** The sentence of a failure code; `identity`: the job belongs to a service identity (JobView.identity), which changes the next
 *  step of assurance_unmet only. */
export const failedText = (reason: string | null, identity = false): string =>
  (identity && reason === "assurance_unmet" ? ASSURANCE_IDENTITY : null) ?? FAILED[reason as keyof typeof FAILED] ?? REFUSED[reason as RefusalReason] ?? "the request could not be completed, so nothing was proposed; send a new request";

/** One poll of a followed job: the read goes through nextJob; true while it should be polled again (the read was not final).
 *  A refusal of the read (the session ended, the membership ended: 4xx) is final: the job is no longer shown and `lost` says why.
 *  A read that got no answer or a server error is polled again, and `contact` says whether the server answered, so the screen
 *  does not say "waiting" with no sign that it lost contact (REC-AUDIT-005 db-discovery-ai-3#1). */
export async function pollJob(jobId: string, d: { call: (url: string) => Promise<Resp>; setJob: SetJob; lost?: (r: Resp) => void; contact?: (answered: boolean) => void }): Promise<boolean> {
  const r = await d.call(`/api/v1/inference/jobs/${jobId}`);
  if (r && !r.ok && !noAnswer(r)) { d.lost?.(r); d.setJob(() => null); return false; }
  d.contact?.(!noAnswer(r));
  if (!r || noAnswer(r)) return true;   // a read with a cut body is no answer too: poll again (review of a64cd8a33, M-1)
  const v = r.data as JobView; d.setJob((cur) => nextJob(cur, v));
  return !FINAL.includes(v.state);
}

/** Cancel a followed job, then re-read it and apply its state before announcing (T-QUAL01-06, re-review M-4): the result settles
 *  with the Cancel button already gone, so focus lands on the message, not on the body when the next poll would remove the button.
 *  When the cancel succeeded but the re-read failed, the cancel response itself is applied (asCancelled, L-9). */
export async function cancelRequest(jobId: string, d: { call: (url: string, body?: unknown) => Promise<Resp>; setJob: SetJob;
  say: (m: ReactNode) => void; fail: (m: ReactNode) => void;
  /** Sends the cancel; the screen passes the action hook's send, so a retry of the same cancel keeps its request id (UI-1). */
  cancel: (jobId: string) => Promise<Resp> }) {
  const r = await d.cancel(jobId);
  const j = readAnswer(await d.call(`/api/v1/inference/jobs/${jobId}`));
  if (j?.ok) { const v = j.data as JobView; d.setJob((cur) => nextJob(cur, v)); } else if (r?.ok) d.setJob(asCancelled);
  // after a cut answer or a 401 a read of the job can remove the Cancel button, so the words ask only for a reload (review of a64cd8a33, L-2)
  if (r?.ok) d.say("Request cancelled."); else d.fail(resultUnknown(r) ? RESULT_UNKNOWN_RELOAD : refusal(r, "Not cancelled: ", "", { ended: ENDED_RELOAD }));
}

/** The conversation's request in flight as the page read it (REC-AUDIT-005 db-discovery-ai-2#1, db-discovery-ai-3#0): followed and
 *  shown after a reload as it was before; cancellable only by its requester (cancel_inference_job). `view`: its state as the job
 *  route gives it, null when that read failed (the first poll reads it). */
export type OpenJob = { id: string; mine: boolean; view: JobView | null };

/** One live context selection as the list shows it. */
export type ContextSelection = { id: string; refType: string; refId: string; sha: string };

/** The list with a selection that the server returned. The server can return one that exists (T-STATE02-09): it is listed once. */
export const withSelection = (cur: ContextSelection[], x: ContextSelection): ContextSelection[] => (cur.some((y) => y.id === x.id) ? cur : [...cur, x]);

/** Remove one selection. Not optimistic: the list changes only when the server removed it (AC-05: what is shown is what is
 *  sent), and it changes from the list as it is when the answer arrives, not as it was at the click, so two quick removals whose
 *  answers cross do not put the first one back (REC-AUDIT-005). The message depends on the answer alone. */
export async function removeSelection(id: string, d: { remove: (id: string) => Promise<Resp>;
  setSelections: (u: (cur: ContextSelection[]) => ContextSelection[]) => void; say: (m: ReactNode) => void; fail: (m: ReactNode) => void }) {
  const r = await d.remove(id);
  d.setSelections((cur) => applyRemoval(cur, id, r).selections);
  if (r?.ok) d.say("Removed from the context."); else d.fail(applyRemoval([], id, r).message);
}

export function ContextAndRequest({ conversationId, draftId, pausedReason = null, initialSelections = [], openJob = null, onProposalReady }: {
  conversationId: string; draftId: string; pausedReason?: string | null;
  /** The conversation's live selections as the page read them from the server: the list starts as what a request would send, not
   *  empty (AC-05; REC-AUDIT-005 H4). null: the page could not read them, so this section says so and neither selects nor
   *  composes, while the rest of the screen stays usable (spec section 13: manual work stays available). */
  initialSelections?: ContextSelection[] | null;
  /** The request in flight the page read; "unread": that read failed, so this section says it cannot tell. */
  openJob?: OpenJob | null | "unread";
  /** Called once when a followed job completes, so the page reads the stored proposal (REC-AUDIT-005 H3). */
  onProposalReady?: () => void;
}) {
  const [refType, setRefType] = useState<RefType>("draft");
  const [refId, setRefId] = useState(draftId);
  const unread = initialSelections === null;
  const [unreadSaid, setUnreadSaid] = useState(false);
  useEffect(() => { setUnreadSaid(unread); }, [unread]);
  const [selections, setSelections] = useState<ContextSelection[]>(initialSelections ?? []);
  const [result, setResult] = useState<InferenceRequestResult | null>(null);
  // the shared action hook (DEC-248 clause 5; REC-AUDIT-006 UI-1): busy until settled, one request id per intent through send
  const { guard, send, busy, s } = useAction();
  const open = openJob === "unread" ? null : openJob;
  const [job, setJob] = useState<JobView | null>(open?.view ?? null);
  // the job followed: the one this screen queued, else the one in flight when the page was read; the server's job is the only
  // source of what is shown about it, so a reload shows it again
  const [followed, setFollowed] = useState<{ id: string; mine: boolean } | null>(open && { id: open.id, mine: open.mine });
  const followedId = followed?.id ?? null;
  // what the polls say of their own, in the job's status region: never an action's result, so no action's focus return is touched
  const [pollNote, setPollNote] = useState<ReactNode>(null);
  const completedId = job?.state === "completed" ? job.job_id : null;
  // once per completed job: the id changes only on that transition; the callback is left out so a new function each render does not re-fire it
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fires on the transition to completed, not when the parent re-renders
  useEffect(() => { if (completedId) onProposalReady?.(); }, [completedId]);
  // A poll that reaches a final state removes the Cancel button; when it had focus, focus goes to the job's state, not to the page
  // body (REQ-UI-01; REC-AUDIT-005 ui-client-1#1). Done here, not through the action hook: a poll is not an action, so it neither
  // takes an action's focus return nor counts as a settled result.
  const cancelButton = useRef<HTMLButtonElement>(null); const jobState = useRef<HTMLDivElement>(null); const cancelFocused = useRef(false);
  useEffect(() => {
    if (!cancelFocused.current || !job || !FINAL.includes(job.state)) return;
    cancelFocused.current = false;
    if (focusLost(document.activeElement as HTMLElement | null, null, document.body)) jobState.current?.focus();
  }, [job]);
  useEffect(() => {
    if (!followedId) return;
    let stop = false;
    const tick = async () => {
      const again = await pollJob(followedId, { call, setJob: (u) => { if (stop) return; cancelFocused.current = !!cancelButton.current && document.activeElement === cancelButton.current; setJob(u); },
        lost: (r) => { if (!stop) setPollNote(refusal(r, "Lost track of the AI request: ", "", { ended: ENDED_RELOAD })); },
        contact: (answered) => { if (!stop) setPollNote((n) => (answered ? null : n ?? "Lost contact with the server; still trying to follow the AI request.")); } });
      if (!stop && again) setTimeout(() => void tick(), 3000);
    };
    void tick();
    return () => { stop = true; };
  }, [followedId]);
  const cancel = () => guard(async () => {
    if (!followedId) return;
    s.begin();
    await cancelRequest(followedId, { call, setJob, say: s.say, fail: s.fail, cancel: (id) => send({ url: `/api/v1/inference/jobs/${id}/cancel`, key: `job-cancel:${id}`, body: {} }) });
  });

  const add = () => guard(async () => {
    s.begin();
    const r = await send({ url: `/api/v1/conversations/${conversationId}/context`, key: "context-add", stateful: true, body: { refType, refId } });
    if (!r.ok) { s.fail(r?.status === 404 ? "Not a reference of this project." : refusal(r, "Not selected: ", "", { ended: ENDED_TEXT_KEPT })); return; }
    const b = r.data as { status: string; selection_id: string; content_sha256: string };
    setSelections((cur) => withSelection(cur, { id: b.selection_id, refType, refId, sha: b.content_sha256 }));
    // the identifier is in the detail of the message, not in its words (REQ-UI-05 (4)); the list below shows it in the same way
    const kind = refType === "object" ? "attachment" : refType;
    s.say(<>{b.status === "unchanged" ? `The ${kind} is already in the context.` : `Selected the ${kind} as context.`} <details className="app-inline-block"><summary>reference</summary><code>{refType}:{refId}</code></details></>);
  });
  // the route reads the request id from the query string (a DELETE has no body)
  const remove = (id: string) => guard(async () => {
    s.begin();
    await removeSelection(id, { remove: (x) => send({ url: `/api/v1/conversations/${conversationId}/context/${x}`, key: `context-remove:${x}`, stateful: true, body: {}, method: "DELETE", idIn: "query" }),
      setSelections, say: s.say, fail: s.fail });
  });
  const request = () => guard(async () => {
    // Classify before rendering (REC-AUDIT-004 F-056): an error body is a message, never a result; the screen and its text stay.
    s.begin();
    // the route stores a refused request (402 cap, 423 paused or no key) under its id: a captured answer ends the intent, so a
    // click after AI resumes or a key is saved sends a new request (REC-AUDIT-006 review round 1, H-1)
    const r = await send({ url: `/api/v1/inference/requests`, key: "inference-request", body: { conversationId, profileId: null },
      settled: (x) => inferenceSettled(x as Resp) });
    const o = composeOutcome<InferenceRequestResult>(r);
    if (o.kind === "message") { s.fail(o.message); return; }
    if (o.result.status === "queued") { setJob(null); setFollowed({ id: o.result.job_id, mine: true }); }
    setResult(o.result); s.say(o.result.status === "queued" ? "AI request sent: queued; the exact request is shown below." : "AI request not sent; the request it would have sent is shown below.");
  });
  const reason = result ? aiRefusalText(result.reason, refusalPausedReason(result, pausedReason)) : null;

  return (
    <section aria-labelledby="c-title">
      <h2 id="c-title">Selected context</h2>
      <p>This, and nothing else, is sent to AI.</p>
      {/* a failed read of the selections: the status container is always on the page, and an effect puts the sentence in from the
          state unread after the first render, so a screen reader speaks it; it goes when a read succeeds (review M-3 and R-6 of N2) */}
      <div role="status" data-unread-selections="">{unreadSaid && <p>{UNREAD_SELECTIONS}</p>}</div>
      <div>
        <select aria-label="Reference type" value={refType} onChange={(e) => setRefType(e.target.value as RefType)}><option value="draft">draft</option><option value="object">attachment (sha256)</option></select>{" "}
        <input aria-label="Reference (draft id or attachment SHA-256)" value={refId} onChange={(e) => setRefId(e.target.value)} className="app-w-md" />{" "}
        <button disabled={busy || unread} onClick={() => void add()}>Add to the context</button>
      </div>
      <ul>{selections.map((s) => <li key={s.id}>{s.refType === "object" ? "attachment" : s.refType} <details className="app-inline-block"><summary>reference</summary><code>{s.refType}:{s.refId}</code></details> {sha(s.sha)} <button aria-label={`Remove ${s.refType}:${s.refId}`} disabled={busy} onClick={() => void remove(s.id)}>Remove</button></li>)}</ul>
      <p><button disabled={busy || unread} onClick={() => void request()}>Send AI request to your workstation (the exact request is shown below)</button></p>
      {s.region}
      {result && (
        <div className="cs-card app-flat app-box">
          {/* "Queued" gives way to the job's own state once it is read, so the two never disagree */}
          <p>{!(result.status === "queued" && job) && <><strong>{result.status === "queued" ? "Queued" : "Not sent"}</strong>{reason ? ` — ${fullStop(reason)}${aiNextStep(result.reason)}` : "."} </>}{allowanceWords(result.allowance)} Manual editing stays fully available.</p>
          <details><summary>Captured request</summary>fingerprint <code title={result.request_sha256}>{result.request_sha256.slice(0, 12)}…</code><pre>{JSON.stringify(result.request, null, 2)}</pre></details>
        </div>
      )}
      {/* the followed job's state, in a region on the page before the first state arrives (T-QUAL01-06, L-2) */}
      {/* a state of the page at load: the region is always rendered, only its content is conditional (REQ-UI-01) */}
      <div role="status">{openJob === "unread" && <p>Whether an AI request of this conversation is waiting or running could not be read. Reload the page to try again.</p>}</div>
      <div tabIndex={-1} ref={jobState}><FollowedJob job={job} mine={followed?.mine ?? true} note={pollNote} /></div>
      {/* outside the status region, so a poll re-announces the state, never the button's label (PR #350 review N-6) */}
      {followed?.mine && job && (job.state === "waiting" || job.state === "running" || job.state === "unavailable") && <p><button ref={cancelButton} disabled={busy} onClick={() => void cancel()}>Cancel request</button></p>}
    </section>
  );
}

/** The followed job's state, in a region on the page before the first state arrives (T-QUAL01-06, L-2). */
export function FollowedJob({ job, mine = true, note = null }: { job: JobView | null; mine?: boolean; note?: ReactNode }) {
  // who takes or holds the job (JOB_CLAIMANTS): a workstation, a service identity's connector, or the server for a cloud request
  const name = job?.identity?.name ? ` ${job.identity.name}` : "";
  const station = mine ? "your workstation" : "the workstation of the member who sent it";
  const whose = job?.waiting_for === "server" ? "the server, which sends it to the AI provider" : job?.waiting_for === "identity" ? `the service identity${name}` : station;
  const holder = job?.held_by === "server" ? "The server is sending it to the AI provider" : job?.held_by === "identity" ? `The service identity${name} is working on it`
    : `${station.charAt(0).toUpperCase()}${station.slice(1)} is working on it`;
  const failure = job?.state === "failed" ? job.failure ?? (job.reason ? { reason: job.reason, detail: "" } : null) : null;
  // the region holds one full sentence; the reason the workstation or provider gave is in a detail after it, outside the region
  return (<>
    <div role="status">
      {job && (
        <p>
          {job.state === "unavailable" ? <><strong>AI assistance unavailable</strong> — {job.reason}. Missing step: {mine
              ? <>pair a workstation and start its connector (<Link href="/devices">My workstation</Link> shows both), yours as the member who sent it.</> : <>the member who sent it pairs a workstation and starts its connector.</>}</>
            : job.state === "waiting" ? <>Waiting for {whose}.</>
            : job.state === "running" ? <>{holder}{job.attempts > 1 ? ` (attempt ${job.attempts})` : ""}.</>
            : job.state === "refused" ? <><strong>AI request ended</strong> — {fullStop(refusedText(job.reason))}{aiNextStep(job.reason)}</>
            : job.state === "completed" ? <>Proposal ready{job.stale_draft ? " — the draft changed meanwhile; it will be reconciled, not applied" : ""}.</>
            : job.state === "failed" ? <><strong>No AI result</strong> — {failedText(job.reason, job.identity != null)}.</>
            : <><strong>No AI result</strong> — {job.state}{job.reason ? `: ${job.reason}` : ""}.</>}
          {job.availability.length > 0 && <small> Interruptions: {job.availability.map((e) => interruptionText(e.event)).join("; ")}.</small>}
          {" "}Manual editing stays fully available.
        </p>
      )}
      {job?.state === "completed" && <details className="app-inline-block"><summary>assurance level</summary>{job.assurance_tier ?? "—"}</details>}
      {note && <div>{note}</div>}
    </div>
    {failure && <details className="app-inline-block"><summary>reason given</summary><span data-shown-value="reason given"><code>{failure.reason}</code>{failure.detail ? <> {failure.detail}</> : null}</span></details>}
  </>);
}
