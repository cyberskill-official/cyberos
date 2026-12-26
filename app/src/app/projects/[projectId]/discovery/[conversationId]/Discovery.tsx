"use client";
// Guided discovery screen (REQ-J02-02; spec §13): exactly one question on screen, visible assumptions,
// an editable proposal that applies to the draft only, and an explicit "AI unavailable" state — never a silent fallback.
import Link from "next/link";
import type { MissingStep } from "./missing";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CurrentQuestion, HistoryItem, OpenProposalStatus, Source } from "@/domain/discovery";
import type { SaveResult } from "@/domain/drafts";
import type { AssumptionSetStatus } from "@/domain/valueSets";
import { ConflictState } from "../../drafts/[draftId]/ConflictState";
import { ContextAndRequest, type ContextSelection, type OpenJob } from "./ContextAndRequest";
import { api } from "@/ui/api";
import { useAction } from "@/ui/announce";
import { applyDisabled, noAnswer, pageStateMoved, readAnswer, storedRefusal, type Resp } from "@/ui/outcomes";
import { ENDED_RELOAD, ENDED_TEXT_KEPT, idUsedAgain, refusal } from "@/ui/refusal";
import { when } from "@/ui/ItemList";
import { PRIMARY } from "@/ui/primary";
import { assumptionText, sourceText } from "@/ui/storedWords";

// Every call goes through api(), which never rejects: no answer is a result with status 0 (REC-AUDIT-004 F-061, REC-AUDIT-005 H12).
const call = (url: string): Promise<Resp> => api(url);
// A 401 does not read the page again, so the text of each box of this screen stays (review of 98e1a8ead, M-1).
const refused = (what: string, r: Resp, ended = ENDED_TEXT_KEPT) => refusal(r, `${what}: `, "", { ended });

/** A stored proposal of this conversation still to act on, read by the page (REC-AUDIT-005 H3; REQ-J02-07): a proposed AI one can
 *  be loaded and applied; any one can be discarded; a conflicted one cannot be applied. */
export type ListedProposal = { id: string; source: Source; status: OpenProposalStatus; content: Record<string, unknown>; created_at: string };
/** What "Apply to draft" sends: a loaded AI proposal is applied by its own id with the edited text, so that proposal itself ends
 *  applied or conflicted; with none loaded, the text is filed as a manual proposal first, as before. */
export const applyCall = (aiId: string | null, content: Record<string, unknown>) =>
  aiId ? { propose: false, proposalId: aiId, body: { content } } : { propose: true, proposalId: null, body: {} };

/** An answer of a single apply, as the action hook gives it. */
type Ans = { ok: boolean; status: number; data: unknown };
/** Does the refusal say that the proposal is no longer open (applied, discarded or conflicted)? The apply route sends it as 422
 *  with `reason: "sdd:proposal_decided"`. A proposal that does not exist is a 404 with no reason (DEC-160). */
const proposalClosed = (a: { data?: unknown } | null | undefined): boolean =>
  !!a?.data && typeof a.data === "object" && (a.data as { reason?: unknown }).reason === "sdd:proposal_decided";
/** Does the answer of an apply decide the loaded AI proposal? Only these do: a success; the draft conflict, which the server
 *  stores under the id (storedRefusal); the refusal that the proposal is no longer open (proposalClosed). Then the screen drops the
 *  loaded proposal and reads the page again, and the next press files the text as a manual proposal. Each other answer of the
 *  apply route keeps it, and the next press applies the same proposal by its id, so the screen never files a manual copy of an act
 *  that the server can still record (round 3, H-1; reviews of 3892c33f5 and 548784a10, M-1):
 *  - no answer (status 0, 5xx, a cut body): the same id, so the server replays what it did;
 *  - 401 (signed out), 403, 404 (no such proposal, or C-06-membership), 423 (maintenance), 429, a 422 on the content, the 409 of
 *    an id used again: a new id. When the person cannot apply it at all, the refusal words say why, and "Discard" or a reload of
 *    the page ends it. */
export const applyDecided = (a: { ok?: boolean; status?: number; data?: unknown } | null | undefined): boolean =>
  !!a && (!!a.ok || storedRefusal(a) || proposalClosed(a));
/** Whether the loaded id stays after an apply: while the answer does not decide that proposal (applyDecided). */
export const keepsLoaded = (a: { ok?: boolean; status?: number; data?: unknown } | null | undefined) => !applyDecided(a);
/** Is the apply intent of a proposal in doubt after this answer? The same rule as intentIds.settle for that intent: no answer puts
 *  it in doubt; a success, a stored refusal or the conflict of an id used again ends it; any other refusal leaves it as it was. */
export const applyInDoubt = (was: boolean, a: Ans | null): boolean =>
  noAnswer(a) ? true : a!.ok || storedRefusal(a) || idUsedAgain(a) ? false : was;
/** Sends the apply of one proposal through the action hook (review of 548784a10, M-1). A lost answer can leave a first copy of the
 *  apply in flight on the server. A second copy with the same id then waits for the row lock and gets 422 sdd:proposal_decided,
 *  although the first copy was recorded. So, when the intent is in doubt and that refusal comes, the same apply goes once more with
 *  the same id, and the server replays the answer of the first copy. One time only. Without an earlier lost answer the intent
 *  is not in doubt, the refusal ended it, and a resend would get a new id, so it would not help.
 *  The case that stays: both copies come from one press (the first copy has no answer yet) and only the 422 arrives. The server
 *  item second-copy-false-refusal closes it. */
export async function sendApply(send: (c: { url: string; key: string; body: Record<string, unknown> }) => Promise<Ans>, proposalId: string,
  body: Record<string, unknown>, inDoubt: boolean): Promise<{ a: Ans; inDoubt: boolean }> {
  const call = { url: `/api/v1/proposals/${proposalId}/apply`, key: `proposal-apply:${proposalId}`, body };
  let a = await send(call);
  if (inDoubt && proposalClosed(a)) a = await send(call);
  return { a, inDoubt: applyInDoubt(inDoubt, a) };
}

export function Discovery({ conversationId, draftId, draftVersion, aiState, missing = null, pausedReason = null, selections = [], proposals = [], openJob = null }: {
  conversationId: string; draftId: string; draftVersion: number;
  aiState: { available: false; reason: string } | { available: true }; missing?: MissingStep | null; pausedReason?: string | null;
  selections?: ContextSelection[] | null;   // the conversation's live context selections, read by the page; null: the read failed
  proposals?: ListedProposal[] | null;      // every proposal proposed or conflicted, newest first, read by the page on each render; null: the read failed
  openJob?: OpenJob | null | "unread";        // the conversation's AI request in flight, read by the page; "unread": the read failed
}) {
  // the conversation as read: loading until the first read answers, failed when that read did not; the empty texts below are shown
  // only for a loaded conversation, never for one not read (REC-AUDIT-005 ui-client-1#6)
  const [state, setState] = useState<CurrentQuestion | "loading" | "failed">("loading");
  const loaded = typeof state === "object" ? state : null;
  const [answer, setAnswer] = useState(""); const [newQ, setNewQ] = useState(""); const [newA, setNewA] = useState("");
  const [proposal, setProposal] = useState(""); const [version, setVersion] = useState(draftVersion);
  const [conflict, setConflict] = useState<Extract<SaveResult, { status: "conflict" }> | null>(null);
  const router = useRouter();
  // the shared action hook (DEC-248 clause 5; REC-AUDIT-006 UI-1): every action of this area runs inside guard, so busy is true
  // until its result and the re-read are on the screen, and each request goes through send, with one request id per intent
  const { guard, send, busy, s } = useAction(); const [applying, setApplying] = useState(false); const { note } = s;
  const box = useRef<HTMLTextAreaElement>(null);
  // the AI proposal whose text is in the box; cleared by an apply answer that decides it (applyDecided). It stays also when the
  // page no longer lists it: the apply by its id then gets the first answer, or the refusal that it is decided (review of
  // 548784a10, M-1)
  const [aiLoaded, setAiLoaded] = useState<string | null>(null);
  // the proposals whose apply intent is in doubt (applyInDoubt)
  const inDoubt = useRef(new Set<string>());
  const aiProposals = (proposals ?? []).filter((x) => x.source === "ai" && x.status === "proposed");
  // one request id per call of an apply intent (this text on this base version; the proposal applied), reused when the same intent
  // is sent again after a call got no answer, so propose and apply replay what happened instead of filing a second proposal that
  // conflicts with the user's own apply (REC-AUDIT-005 db-discovery-ai-1#7); new ones once the server decided the apply.
  // Both calls use the hook's intent form (T-STATE02-02 review M-3). The propose intent does not end on its own success. It ends
  // when the server decides the apply. `decided` counts the decided applies, and it is the version of the propose intent.
  const decided = useRef(0);

  // re-reads the conversation and returns the response; the caller says what it means (a failed load is not an action's result)
  const refresh = useCallback(async () => {
    const r = readAnswer(await call(`/api/v1/conversations/${conversationId}`));
    if (r?.ok) setState(r.data as CurrentQuestion);
    return r;
  }, [conversationId]);
  // only this first read sets "failed": a failed re-read after an action keeps the conversation already shown
  useEffect(() => { void refresh().then((r) => { if (!r?.ok) { setState((cur) => (typeof cur === "object" ? cur : "failed")); note(refused("Could not load the conversation", r, ENDED_RELOAD)); } }); }, [refresh, note]);
  async function loadAgain() {
    s.begin();
    const r = await refresh();
    if (r?.ok) s.say("Conversation loaded."); else s.fail(refused("Could not load the conversation", r, ENDED_RELOAD));
  }

  // each result is announced after the screen is re-read, so focus returns to a control that is still there (T-QUAL01-06); when
  // the re-read fails the result says so, and focus still returns (L-4)
  async function done(ok: string) {
    const l = await refresh();
    if (l?.ok) s.say(ok); else s.fail(<>{ok} {refused("The conversation could not be reloaded", l, ENDED_RELOAD)}</>);
  }
  const submitAnswer = () => guard(async () => {
    if (!loaded?.question) return;
    s.begin();
    const r = await send({ url: `/api/v1/questions/${loaded.question.question_id}/answer`, key: `answer:${loaded.question.question_id}`, body: { text: answer } });
    if (r.ok) { setAnswer(""); await done("Answer recorded."); } else s.fail(refused("Not recorded", r));
  });
  const queueQuestion = () => guard(async () => {
    s.begin();
    const r = await send({ url: `/api/v1/conversations/${conversationId}/questions`, key: "question-add", body: { text: newQ, source: "manual" } });
    if (r.ok) { setNewQ(""); await done("Question queued."); } else s.fail(refused("Question not queued", r));
  });
  const addAssumption = () => guard(async () => {
    s.begin();
    const r = await send({ url: `/api/v1/conversations/${conversationId}/assumptions`, key: "assumption-add", body: { text: newA, source: "manual" } });
    if (r.ok) { setNewA(""); await done("Assumption added."); } else s.fail(refused("Assumption not recorded", r));
  });
  const setAssumption = (id: string, status: AssumptionSetStatus) => guard(async () => {
    s.begin();
    const r = await send({ url: `/api/v1/assumptions/${id}`, key: `assumption:${id}:${status}`, stateful: true, body: { status }, method: "PATCH" });
    if (r.ok) await done(`Assumption ${status}.`); else s.fail(refused(`Assumption not ${status}`, r));
  });
  // the button that loads disables itself (the box now holds text), so focus goes to the box and the result is announced (REQ-UI-01)
  function loadAi(x: ListedProposal) {
    s.begin(); setProposal(JSON.stringify(x.content, null, 2)); setAiLoaded(x.id); box.current?.focus();
    s.say("The AI proposal is in the box; edit it, then apply.");
  }
  const applyProposal = () => guard(async () => {
    s.begin();
    let content: Record<string, unknown>;
    try { content = JSON.parse(proposal); } catch { s.fail("Proposal must be valid JSON"); return; }
    setApplying(true);
    try { await proposeAndApply(content); } finally { setApplying(false); }
  });
  // "Re-apply mine on top of current" applies the box's text on the current version here, as it saves in the draft editor
  // (REC-AUDIT-005 db-discovery-ai-1#4): before, it only put the text back in the box and nothing was applied
  const keepMine = (base: number) => guard(async () => {
    if (applying) return;
    s.begin();
    let content: Record<string, unknown>;
    try { content = JSON.parse(proposal); } catch { s.fail("Proposal must be valid JSON"); return; }
    setVersion(base); setApplying(true);
    try { await proposeAndApply(content, base); } finally { setApplying(false); }
  });
  async function proposeAndApply(content: Record<string, unknown>, base = version) {
    const c = applyCall(aiLoaded, content);
    let id = c.proposalId;
    if (c.propose) {
      const p = await send({ url: `/api/v1/conversations/${conversationId}/proposals`, key: "proposal", body: { baseVersion: base, content, source: "manual" },
        version: decided.current, settled: () => false });
      if (!p?.ok) { s.fail(refused("Not proposed", p)); return; }
      id = (p.data as { proposal_id: string }).proposal_id;
    }
    const pid = id as string;
    const r = await sendApply(send, pid, c.body, inDoubt.current.has(pid));
    const a = r.a; if (r.inDoubt) inDoubt.current.add(pid); else inDoubt.current.delete(pid);
    // an answer that decides the AI proposal drops the loaded id, and the page reads the list again; each other answer keeps it, so
    // the next press applies the same proposal (keepsLoaded)
    const keep = keepsLoaded(a);
    if (!keep) { setAiLoaded(null); decided.current += 1; }
    // a request id used again with other inputs is not a draft conflict: it ends the apply intent, the loaded id stays
    // (keepsLoaded), and the screen gives the reload words (T-STATE02-08)
    if (a?.status === 409 && !idUsedAgain(a)) { setConflict(a.data as Extract<SaveResult, { status: "conflict" }>); s.fail("Not applied: someone saved a newer draft version (both are shown below)."); if (!c.propose) router.refresh(); return; }
    // only an answer that decides the proposal refreshes the page (round 3, H-1; review of 3892c33f5, M-1)
    if (!a?.ok) { s.fail(refused("Not applied", a)); if (!c.propose && !keep) router.refresh(); return; }
    const v = (a.data as { version: number }).version;
    setVersion(v); setConflict(null); s.say(`Applied to the draft as version ${v}. Approval is unaffected.`, { refresh: !c.propose });
  }
  // REQ-J02-07: the refreshed page no longer lists it, so focus goes to the message announcing the result (REQ-UI-01)
  const discard = (x: ListedProposal) => guard(async () => {
    s.begin();
    const r = await send({ url: `/api/v1/proposals/${x.id}/discard`, key: `proposal-discard:${x.id}`, body: {} });
    if (r.ok) { if (aiLoaded === x.id) setAiLoaded(null); s.say("Proposal discarded. Its text stays stored with the conversation; no draft changed.", { refresh: true }); }
    else { s.fail(refused("Not discarded", r)); if (pageStateMoved(r)) router.refresh(); }   // the rule of each refusal: no read on a 401, a fault or no answer
  });

  // the one primary act (REQ-UI-04; F-UX-01): an open question's answer first (the queue's question item); else the proposal waiting:
  // the conflict's way on, apply what the box holds, load the newest AI proposal, or discard the first that can no longer apply.
  // shortcut: an open question and a waiting proposal share this screen, so the proposal item lands behind the answer; upgrade when each queue item opens its own place
  const openQuestion = state !== "loading" && state !== "failed" && !!state.question;
  const waiting = proposals ?? [];
  const firstAi = waiting.find((x) => x.source === "ai" && x.status === "proposed");
  const proposalPrimary = openQuestion || conflict ? null : proposal.trim() !== "" ? "apply" : firstAi ? `load:${firstAi.id}`
    : waiting[0] ? `discard:${waiting[0].id}` : null;
  return (
    <div className="app-stack-lg">
      <div role="status">{!aiState.available && (
        <aside className="cs-card app-flat app-box">
          <strong>AI assistance unavailable</strong> — {aiState.reason}. Everything below works manually; drafts are preserved.
          {missing && <p className="app-tight">Missing step: {missing.yours ? <><Link href={missing.href}>{missing.step}</Link>, yours as the {missing.actor}</> : <>{missing.step}; the {missing.actor} takes it</>}.</p>}
        </aside>
      )}</div>
      <section aria-labelledby="q-title">
        <h2 id="q-title">Current question</h2>
        {loaded && <p>{loaded.remaining_open} open.</p>}
        {state === "loading" ? <p>Loading the conversation…</p>
          : state === "failed" ? <p>The conversation is not loaded. <button disabled={busy} onClick={() => void loadAgain()}>Load again</button></p>
          : state.question ? (
          <>
            <p className="app-lead">{state.question.text} <small>({sourceText(state.question.source)})</small></p>
            <textarea aria-label="Your answer" value={answer} onChange={(e) => setAnswer(e.target.value)} rows={4} className="app-w-full" placeholder="Your answer" />
            <div><button {...PRIMARY} onClick={() => void submitAnswer()} disabled={busy || !answer.trim()}>Record answer</button></div>
          </>
        ) : <p>No open question. Queue one below.</p>}
        <p><input aria-label="Queue a clarification question" value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="Queue a clarification question" className="app-w-md" />{" "}
          <button disabled={busy || !newQ.trim()} onClick={() => void queueQuestion()}>Queue the question</button></p>
        {s.region}
      </section>

      {loaded && <DiscoveryHistory history={loaded.history} />}

      <section aria-labelledby="a-title">
        <h2 id="a-title">Assumptions</h2>
        <p>Every member sees them.</p>
        <ul>{loaded?.assumptions.map((a) => (
          <li key={a.id}>{a.text} <small>[{assumptionText(a.status)}, {sourceText(a.source)}]</small>{" "}
            {a.status === "visible" && <button aria-label={`Confirm the assumption: ${a.text}`} disabled={busy} onClick={() => void setAssumption(a.id, "confirmed")}>Confirm the assumption</button>}{" "}
            <button aria-label={`Retract the assumption: ${a.text}`} disabled={busy} onClick={() => void setAssumption(a.id, "retracted")}>Retract the assumption</button></li>))}</ul>
        <p><input aria-label="State an assumption" value={newA} onChange={(e) => setNewA(e.target.value)} placeholder="State an assumption" className="app-w-md" />{" "}
          <button disabled={busy || !newA.trim()} onClick={() => void addAssumption()}>Add the assumption</button></p>
      </section>

      <ContextAndRequest conversationId={conversationId} draftId={draftId} pausedReason={pausedReason} initialSelections={selections} openJob={openJob} onProposalReady={() => router.refresh()} />

      <section aria-labelledby="p-title">
        <h2 id="p-title">Proposal for the draft</h2>
        <p>The draft is at version {version}.</p>
        <p>Edit freely; applying saves a new draft version. It never changes a package or an approval.</p>
        {proposals === null && <p>The proposals could not be loaded, so none is listed here. Reload the page to try again; a proposal you type still applies.</p>}
        {aiProposals.length > 0 && <p>{aiProposals.length === 1 ? "An AI proposal is ready." : `${aiProposals.length} AI proposals are ready, newest first.`} Load one into the box to edit and apply it; nothing is applied until you choose Apply to draft.{proposal.trim() !== "" && !aiProposals.some((x) => x.id === aiLoaded) ? " The box already holds text; clear it to load one." : ""}</p>}
        {proposals && proposals.length > 0 && (
          <>
            <p>Proposals not applied, newest first. Discarding one keeps its text stored with the conversation and changes no draft.</p>
            <ul>{proposals.map((x) => { const at = when(x.created_at); const kind = sourceText(x.source); return (
              <li key={x.id}>{x.source === "ai" ? "AI" : "Manual"} proposal of <time dateTime={x.created_at}>{at}</time>
                {x.status === "conflicted" && <small> (conflicted: a newer draft version was saved first, so it cannot be applied; type it again on the current version, or discard it)</small>}{" "}
                {x.source === "ai" && x.status === "proposed" && <button aria-label={`Load the AI proposal of ${at} into the box`} disabled={proposal.trim() !== ""} {...(proposalPrimary === `load:${x.id}` ? PRIMARY : {})} onClick={() => loadAi(x)}>Load it into the box</button>}{" "}
                <button aria-label={`Discard this proposal: the ${kind} proposal of ${at}`} disabled={busy} {...(proposalPrimary === `discard:${x.id}` ? PRIMARY : {})} onClick={() => void discard(x)}>Discard this proposal</button>
                {aiLoaded === x.id && <small> In the box: applying saves this proposal with your edits.</small>}</li>); })}</ul>
          </>
        )}
        <textarea ref={box} aria-label="Proposal (JSON)" value={proposal} onChange={(e) => { setProposal(e.target.value); if (!e.target.value.trim()) setAiLoaded(null); }} rows={8} className="app-w-full app-mono" placeholder='{"intent": "..."}' />
        <p><button disabled={busy || applyDisabled(applying, proposal)} onClick={() => void applyProposal()} {...(proposalPrimary === "apply" ? PRIMARY : {})}>Apply to draft</button></p>
        {/* the conflict panel leaves with Continue, or with a re-apply the server accepted: the hook announces it and focus goes to the message (REQ-UI-01; REC-AUDIT-005 ui-client-1#1) */}
        {conflict && <ConflictState conflict={conflict} busy={busy || applying} nested primary={!openQuestion}
          onRetryOnCurrent={(cur) => { s.begin(); setVersion(cur.version); setProposal(JSON.stringify(cur.content, null, 2)); setConflict(null); s.say("Continuing from the current version."); }}
          onKeepMine={() => void keepMine(conflict.current.version)} />}
      </section>
    </div>
  );
}

// Discovery history (REQ-J02-06; AC-48): answered questions with their answers and retracted assumptions with their retraction
// time, in the order current_question returns them (oldest first), beside the open question.
export function DiscoveryHistory({ history }: { history: HistoryItem[] }) {
  return (
    <section aria-labelledby="h-title">
      <h2 id="h-title">History</h2>
      {history.length === 0 ? <p>Nothing answered or retracted yet.</p> : (
        <ol>{history.map((h) => h.kind === "answered" ? (
          <li key={`q-${h.question_id}`}><strong>Q{h.seq}: {h.question}</strong> <small>({sourceText(h.source)})</small><br />
            Answer: {h.answer} <small>— answered <time dateTime={h.at}>{when(h.at)}</time></small></li>
        ) : (
          <li key={`a-${h.id}`}>Assumption retracted: <s>{h.text}</s> <small>({sourceText(h.source)}) — retracted {h.at
            ? <time dateTime={h.at}>{when(h.at)}</time> : "at a time not recorded"}</small></li>
        ))}</ol>
      )}
    </section>
  );
}
