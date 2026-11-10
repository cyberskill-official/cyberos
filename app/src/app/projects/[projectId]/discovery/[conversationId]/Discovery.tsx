"use client";
// Guided discovery screen (REQ-J02-02; spec §13): exactly one question on screen, visible assumptions,
// an editable proposal that applies to the draft only, and an explicit "AI unavailable" state — never a silent fallback.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { CurrentQuestion, HistoryItem } from "@/domain/discovery";
import type { SaveResult } from "@/domain/drafts";
import { ConflictState } from "../../drafts/[draftId]/ConflictState";
import { ContextAndRequest, type ContextSelection } from "./ContextAndRequest";
import { api } from "@/ui/api";
import { useActionStatus } from "@/ui/announce";
import { applyDisabled, type Resp } from "@/ui/outcomes";
import { refusal } from "@/ui/refusal";
import { when } from "@/ui/ItemList";

const rid = () => crypto.randomUUID();
// Every call goes through the guarded api() helper; a network failure is null, never an unhandled rejection (REC-AUDIT-004 F-061).
const call = (url: string, body?: unknown, method?: string): Promise<Resp> => api(url, body, method).catch(() => null);
const refused = (what: string, r: Resp) => refusal(r, `${what}: `);

/** A stored AI proposal the page read for this conversation (REC-AUDIT-005 H3). */
export type AiProposal = { id: string; content: Record<string, unknown>; created_at: string };
/** What "Apply to draft" sends: a loaded AI proposal is applied by its own id with the edited text, so that proposal itself ends
 *  applied or conflicted; with none loaded, the text is filed as a manual proposal first, as before. */
export const applyCall = (aiId: string | null, content: Record<string, unknown>) =>
  aiId ? { propose: false, proposalId: aiId, body: { content } } : { propose: true, proposalId: null, body: {} };

export function Discovery({ conversationId, draftId, draftVersion, aiState, pausedReason = null, selections = [], aiProposal = null }: {
  conversationId: string; draftId: string; draftVersion: number;
  aiState: { available: false; reason: string } | { available: true }; pausedReason?: string | null;
  selections?: ContextSelection[] | null;   // the conversation's live context selections, read by the page; null: the read failed
  aiProposal?: AiProposal | null;           // the newest AI proposal still proposed, read by the page on every render
}) {
  const [state, setState] = useState<CurrentQuestion | null>(null);
  const [answer, setAnswer] = useState(""); const [newQ, setNewQ] = useState(""); const [newA, setNewA] = useState("");
  const [proposal, setProposal] = useState(""); const [version, setVersion] = useState(draftVersion);
  const [conflict, setConflict] = useState<Extract<SaveResult, { status: "conflict" }> | null>(null);
  const s = useActionStatus(); const [applying, setApplying] = useState(false); const { note } = s;
  const router = useRouter();
  // the AI proposal whose text is in the box; cleared by any apply outcome, so a retry never re-applies a proposal that ended
  const [aiLoaded, setAiLoaded] = useState<string | null>(null);

  // re-reads the conversation and returns the response; the caller says what it means (a failed load is not an action's result)
  const refresh = useCallback(async () => {
    const r = await call(`/api/v1/conversations/${conversationId}`);
    if (r?.ok) setState(r.data as CurrentQuestion);
    return r;
  }, [conversationId]);
  useEffect(() => { void refresh().then((r) => { if (!r?.ok) note(refused("Could not load the conversation", r)); }); }, [refresh, note]);

  // each result is announced after the screen is re-read, so focus returns to a control that is still there (T-QUAL01-06); when
  // the re-read fails the result says so, and focus still returns (L-4)
  async function done(ok: string) {
    const l = await refresh();
    if (l?.ok) s.say(ok); else s.fail(<>{ok} {refused("The conversation could not be reloaded", l)}</>);
  }
  async function submitAnswer() {
    if (!state?.question) return;
    s.begin();
    const r = await call(`/api/v1/questions/${state.question.question_id}/answer`, { text: answer, requestId: rid() });
    if (r?.ok) { setAnswer(""); await done("Answer recorded."); } else s.fail(refused("Not recorded", r));
  }
  async function queueQuestion() {
    s.begin();
    const r = await call(`/api/v1/conversations/${conversationId}/questions`, { text: newQ, source: "manual", requestId: rid() });
    if (r?.ok) { setNewQ(""); await done("Question queued."); } else s.fail(refused("Question not queued", r));
  }
  async function addAssumption() {
    s.begin();
    const r = await call(`/api/v1/conversations/${conversationId}/assumptions`, { text: newA, source: "manual", requestId: rid() });
    if (r?.ok) { setNewA(""); await done("Assumption added."); } else s.fail(refused("Assumption not recorded", r));
  }
  async function setAssumption(id: string, status: "confirmed" | "retracted") {
    s.begin();
    const r = await call(`/api/v1/assumptions/${id}`, { status, requestId: rid() }, "PATCH");
    if (r?.ok) await done(`Assumption ${status}.`); else s.fail(refused(`Assumption not ${status}`, r));
  }
  async function applyProposal() {
    s.begin();
    let content: Record<string, unknown>;
    try { content = JSON.parse(proposal); } catch { s.fail("Proposal must be valid JSON"); return; }
    setApplying(true);
    try { await proposeAndApply(content); } finally { setApplying(false); }
  }
  async function proposeAndApply(content: Record<string, unknown>) {
    const c = applyCall(aiProposal && aiLoaded === aiProposal.id ? aiLoaded : null, content); setAiLoaded(null);
    let id = c.proposalId;
    if (c.propose) {
      const p = await call(`/api/v1/conversations/${conversationId}/proposals`, { baseVersion: version, content, source: "manual", requestId: rid() });
      if (!p?.ok) { s.fail(refused("Not proposed", p)); return; }
      id = (p.data as { proposal_id: string }).proposal_id;
    }
    const a = await call(`/api/v1/proposals/${id}/apply`, { ...c.body, requestId: rid() });
    if (!c.propose) router.refresh();   // the AI proposal has ended, applied or conflicted: the page reads the list again
    if (a?.status === 409) { setConflict(a.data as Extract<SaveResult, { status: "conflict" }>); s.fail("Not applied: someone saved a newer draft version (both are shown below)."); return; }
    if (!a?.ok) { s.fail(refused("Not applied", a)); return; }
    const v = (a.data as { version: number }).version;
    setVersion(v); s.say(`Applied to the draft as version ${v}. Approval is unaffected.`);
  }

  return (
    <div className="app-stack-lg">
      <div role="status">{!aiState.available && (
        <aside className="cs-card cs-card--flat app-box">
          <strong>AI assistance unavailable</strong> — {aiState.reason}. Everything below works manually; drafts are preserved.
        </aside>
      )}</div>
      <section aria-labelledby="q-title">
        <h2 id="q-title">Current question{state ? ` (${state.remaining_open} open)` : ""}</h2>
        {state?.question ? (
          <>
            <p className="app-lead">{state.question.text} <small>({state.question.source})</small></p>
            <textarea aria-label="Your answer" value={answer} onChange={(e) => setAnswer(e.target.value)} rows={4} className="app-w-full" placeholder="Your answer" />
            <div><button onClick={() => void submitAnswer()} disabled={!answer.trim()}>Record answer</button></div>
          </>
        ) : <p>No open question. Queue one below.</p>}
        <p><input aria-label="Queue a clarification question" value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="Queue a clarification question" className="app-w-md" />{" "}
          <button onClick={() => void queueQuestion()} disabled={!newQ.trim()}>Queue</button></p>
        {s.region}
      </section>

      <DiscoveryHistory history={state?.history ?? []} />

      <section aria-labelledby="a-title">
        <h2 id="a-title">Assumptions (visible)</h2>
        <ul>{state?.assumptions.map((a) => (
          <li key={a.id}>{a.text} <small>[{a.status}, {a.source}]</small>{" "}
            {a.status === "visible" && <button aria-label={`Confirm: ${a.text}`} onClick={() => void setAssumption(a.id, "confirmed")}>Confirm</button>}{" "}
            <button aria-label={`Retract: ${a.text}`} onClick={() => void setAssumption(a.id, "retracted")}>Retract</button></li>))}</ul>
        <p><input aria-label="State an assumption" value={newA} onChange={(e) => setNewA(e.target.value)} placeholder="State an assumption" className="app-w-md" />{" "}
          <button onClick={() => void addAssumption()} disabled={!newA.trim()}>Add</button></p>
      </section>

      <ContextAndRequest conversationId={conversationId} draftId={draftId} pausedReason={pausedReason} initialSelections={selections} onProposalReady={() => router.refresh()} />

      <section aria-labelledby="p-title">
        <h2 id="p-title">Proposal → draft (version {version})</h2>
        <p>Edit freely; applying saves a new draft version. It never changes a package or an approval.</p>
        {aiProposal && (
          <p>An AI proposal is ready (<time dateTime={aiProposal.created_at}>{when(aiProposal.created_at)}</time>).{" "}
            <button disabled={proposal.trim() !== ""} onClick={() => { setProposal(JSON.stringify(aiProposal.content, null, 2)); setAiLoaded(aiProposal.id); }}>Load it into the box</button>{" "}
            <small>{aiLoaded === aiProposal.id ? "Loaded: edit it, then apply. Applying saves this proposal with your edits."
              : proposal.trim() !== "" ? "The box already holds text; clear it to load the AI proposal." : "Nothing is applied until you choose Apply to draft."}</small></p>
        )}
        <textarea aria-label="Proposal (JSON)" value={proposal} onChange={(e) => setProposal(e.target.value)} rows={8} className="app-w-full cs-mono" placeholder='{"intent": "..."}' />
        <p><button onClick={() => void applyProposal()} disabled={applyDisabled(applying, proposal)}>Apply to draft</button></p>
        {conflict && <ConflictState conflict={conflict}
          onRetryOnCurrent={(cur) => { setVersion(cur.version); setProposal(JSON.stringify(cur.content, null, 2)); setConflict(null); }}
          onKeepMine={(yours) => { setVersion(conflict.current.version); setProposal(JSON.stringify(yours.content, null, 2)); setConflict(null); }} />}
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
          <li key={`q-${h.question_id}`}><strong>Q{h.seq}: {h.question}</strong> <small>({h.source})</small><br />
            Answer: {h.answer} <small>— answered <time dateTime={h.at}>{when(h.at)}</time></small></li>
        ) : (
          <li key={`a-${h.id}`}>Assumption retracted: <s>{h.text}</s> <small>({h.source}) — retracted {h.at
            ? <time dateTime={h.at}>{when(h.at)}</time> : "at a time not recorded"}</small></li>
        ))}</ol>
      )}
    </section>
  );
}
