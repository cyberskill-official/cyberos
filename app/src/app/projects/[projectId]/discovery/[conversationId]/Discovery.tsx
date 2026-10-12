"use client";
// Guided discovery screen (REQ-J02-02; spec §13): exactly one question on screen, visible assumptions,
// an editable proposal that applies to the draft only, and an explicit "AI unavailable" state — never a silent fallback.
import { useCallback, useEffect, useState } from "react";
import type { CurrentQuestion } from "@/domain/discovery";
import type { SaveResult } from "@/domain/drafts";
import { ConflictState } from "../../drafts/[draftId]/ConflictState";
import { ContextAndRequest } from "./ContextAndRequest";

const rid = () => crypto.randomUUID();
async function post(url: string, body: unknown, method = "POST") {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { ok: r.ok, status: r.status, body: await r.json() };
}

export function Discovery({ conversationId, draftId, draftVersion, aiState, pausedReason = null }: {
  conversationId: string; draftId: string; draftVersion: number;
  aiState: { available: false; reason: string } | { available: true }; pausedReason?: string | null;
}) {
  const [state, setState] = useState<CurrentQuestion | null>(null);
  const [answer, setAnswer] = useState(""); const [newQ, setNewQ] = useState(""); const [newA, setNewA] = useState("");
  const [proposal, setProposal] = useState(""); const [version, setVersion] = useState(draftVersion);
  const [conflict, setConflict] = useState<Extract<SaveResult, { status: "conflict" }> | null>(null);
  const [msg, setMsg] = useState("");

  const refresh = useCallback(async () => {
    const r = await fetch(`/api/v1/conversations/${conversationId}`, { cache: "no-store" });
    if (r.ok) setState(await r.json());
  }, [conversationId]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function submitAnswer() {
    if (!state?.question) return;
    const r = await post(`/api/v1/questions/${state.question.question_id}/answer`, { text: answer, requestId: rid() });
    setMsg(r.ok ? "Answer recorded." : `Not recorded: ${r.body.error}`); if (r.ok) setAnswer(""); await refresh();
  }
  async function queueQuestion() {
    const r = await post(`/api/v1/conversations/${conversationId}/questions`, { text: newQ, source: "manual", requestId: rid() });
    if (r.ok) setNewQ(""); await refresh();
  }
  async function addAssumption() {
    const r = await post(`/api/v1/conversations/${conversationId}/assumptions`, { text: newA, source: "manual", requestId: rid() });
    if (r.ok) setNewA(""); await refresh();
  }
  async function setAssumption(id: string, status: "confirmed" | "retracted") {
    await post(`/api/v1/assumptions/${id}`, { status, requestId: rid() }, "PATCH"); await refresh();
  }
  async function applyProposal() {
    let content: Record<string, unknown>;
    try { content = JSON.parse(proposal); } catch { setMsg("Proposal must be valid JSON"); return; }
    const p = await post(`/api/v1/conversations/${conversationId}/proposals`, { baseVersion: version, content, source: "manual", requestId: rid() });
    if (!p.ok) { setMsg(`Not proposed: ${p.body.error}`); return; }
    const a = await post(`/api/v1/proposals/${p.body.proposal_id}/apply`, { requestId: rid() });
    if (a.status === 409) { setConflict(a.body); return; }
    if (!a.ok) { setMsg(`Not applied: ${a.body.error}`); return; }
    setVersion(a.body.version); setMsg(`Applied to the draft as version ${a.body.version}. Approval is unaffected.`);
  }

  return (
    <div style={{ display: "grid", gap: "1.5rem" }}>
      {!aiState.available && (
        <aside role="status" style={{ border: "1px solid #6b7280", padding: ".75rem 1rem", borderRadius: 8 }}>
          <strong>AI assistance unavailable</strong> — {aiState.reason}. Everything below works manually; drafts are preserved.
        </aside>
      )}
      <section aria-labelledby="q-title">
        <h2 id="q-title">Current question{state ? ` (${state.remaining_open} open)` : ""}</h2>
        {state?.question ? (
          <>
            <p style={{ fontSize: "1.1rem" }}>{state.question.text} <small>({state.question.source})</small></p>
            <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={4} style={{ width: "100%" }} placeholder="Your answer" />
            <p><button onClick={() => void submitAnswer()} disabled={!answer.trim()}>Record answer</button> {msg}</p>
          </>
        ) : <p>No open question. Queue one below.</p>}
        <p><input value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="Queue a clarification question" style={{ width: "70%" }} />{" "}
          <button onClick={() => void queueQuestion()} disabled={!newQ.trim()}>Queue</button></p>
      </section>

      <section aria-labelledby="a-title">
        <h2 id="a-title">Assumptions (visible)</h2>
        <ul>{state?.assumptions.map((a) => (
          <li key={a.id}>{a.text} <small>[{a.status}, {a.source}]</small>{" "}
            {a.status === "visible" && <button onClick={() => void setAssumption(a.id, "confirmed")}>Confirm</button>}{" "}
            <button onClick={() => void setAssumption(a.id, "retracted")}>Retract</button></li>))}</ul>
        <p><input value={newA} onChange={(e) => setNewA(e.target.value)} placeholder="State an assumption" style={{ width: "70%" }} />{" "}
          <button onClick={() => void addAssumption()} disabled={!newA.trim()}>Add</button></p>
      </section>

      <ContextAndRequest conversationId={conversationId} draftId={draftId} pausedReason={pausedReason} />

      <section aria-labelledby="p-title">
        <h2 id="p-title">Proposal → draft (version {version})</h2>
        <p>Edit freely; applying saves a new draft version. It never changes a package or an approval.</p>
        <textarea value={proposal} onChange={(e) => setProposal(e.target.value)} rows={8} style={{ width: "100%", fontFamily: "monospace" }} placeholder='{"intent": "..."}' />
        <p><button onClick={() => void applyProposal()} disabled={!proposal.trim()}>Apply to draft</button></p>
        {conflict && <ConflictState conflict={conflict}
          onRetryOnCurrent={(cur) => { setVersion(cur.version); setProposal(JSON.stringify(cur.content, null, 2)); setConflict(null); }}
          onKeepMine={(yours) => { setVersion(conflict.current.version); setProposal(JSON.stringify(yours.content, null, 2)); setConflict(null); }} />}
      </section>
    </div>
  );
}
