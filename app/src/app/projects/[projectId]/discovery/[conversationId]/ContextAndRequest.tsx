"use client";
// Selected context picker (only this project's references; REQ-AI-06) and the inspectable outbound request
// (REQ-J02-03): the exact neutral request is shown with its hash, together with cap/reset and the refusal reason (§13).
// Once queued, the job is followed (T-AIPORT01-04, spec §13 "device asleep"): waiting, running, or an explicit "unavailable" with
// its reason while no paired workstation is connected — never sent elsewhere — and failed/expired with the reason; it can be
// cancelled; manual editing stays available throughout.
import { useEffect, useState, type ReactNode } from "react";
import type { InferenceRequestResult, JobView } from "@/domain/inference";
import { api } from "@/ui/api";
import { aiRefusalText, applyRemoval, composeOutcome, type Resp } from "@/ui/outcomes";
import { refusal } from "@/ui/refusal";

const rid = () => crypto.randomUUID();
// Every call goes through the guarded api() helper; a network failure is null, never an unhandled rejection (REC-AUDIT-004 F-061).
const call = (url: string, body?: unknown, method?: string): Promise<Resp> => api(url, body, method).catch(() => null);
export function ContextAndRequest({ conversationId, draftId, pausedReason = null }: { conversationId: string; draftId: string; pausedReason?: string | null }) {
  const [refType, setRefType] = useState<"draft" | "object">("draft");
  const [refId, setRefId] = useState(draftId);
  const [selections, setSelections] = useState<Array<{ id: string; refType: string; refId: string; sha: string }>>([]);
  const [result, setResult] = useState<InferenceRequestResult | null>(null);
  const [msg, setMsg] = useState<ReactNode>("");
  const [job, setJob] = useState<JobView | null>(null);
  const queuedId = result?.status === "queued" ? result.job_id : null;
  useEffect(() => {
    if (!queuedId) return;
    let stop = false;
    const tick = async () => {
      const r = await call(`/api/v1/inference/jobs/${queuedId}`);
      if (!stop && r?.ok) { const v = r.data as JobView; setJob(v); if (["completed", "failed", "expired", "cancelled"].includes(v.state)) return; }
      if (!stop) setTimeout(() => void tick(), 3000);
    };
    void tick();
    return () => { stop = true; };
  }, [queuedId]);
  async function cancel() {
    if (!queuedId) return;
    const r = await call(`/api/v1/inference/jobs/${queuedId}/cancel`, { requestId: rid() });
    setMsg(r?.ok ? "Request cancelled." : refusal(r, "Not cancelled: "));
  }

  async function add() {
    const r = await call(`/api/v1/conversations/${conversationId}/context`, { refType, refId, requestId: rid() });
    if (!r?.ok) { setMsg(r?.status === 404 ? "Not a reference of this project." : refusal(r, "Not selected: ")); return; }
    const b = r.data as { selection_id: string; content_sha256: string };
    setSelections((s) => [...s, { id: b.selection_id, refType, refId, sha: b.content_sha256 }]); setMsg("");
  }
  async function remove(id: string) {
    // Not optimistic: the list changes only when the server removed the selection (AC-05: what is shown is what is sent).
    const r = await call(`/api/v1/conversations/${conversationId}/context/${id}?requestId=${rid()}`, undefined, "DELETE");
    const o = applyRemoval(selections, id, r); setSelections(o.selections); setMsg(o.message);
  }
  async function request() {
    // Classify before rendering (REC-AUDIT-004 F-056): an error body is a message, never a result; the screen and its text stay.
    const r = await api(`/api/v1/inference/requests`, { conversationId, profileId: null, requestId: rid() }).catch(() => null);
    const o = composeOutcome<InferenceRequestResult>(r);
    if (o.kind === "message") { setMsg(o.message); return; }
    setMsg(""); setJob(null); setResult(o.result);
  }
  const reason = result ? aiRefusalText(result.reason, pausedReason) : null;

  return (
    <section aria-labelledby="c-title">
      <h2 id="c-title">Selected context (sent to AI, nothing else)</h2>
      <div>
        <select value={refType} onChange={(e) => setRefType(e.target.value as "draft" | "object")}><option value="draft">draft</option><option value="object">attachment (sha256)</option></select>{" "}
        <input value={refId} onChange={(e) => setRefId(e.target.value)} style={{ width: "55%" }} />{" "}
        <button onClick={() => void add()}>Select</button> {msg}
      </div>
      <ul>{selections.map((s) => <li key={s.id}><code>{s.refType}:{s.refId}</code> <small>{s.sha.slice(0, 12)}…</small> <button onClick={() => void remove(s.id)}>Remove</button></li>)}</ul>
      <p><button onClick={() => void request()}>Compose AI request (inspect before anything is sent)</button></p>
      {result && (
        <div style={{ border: "1px solid #6b7280", padding: ".75rem 1rem", borderRadius: 8 }}>
          <p><strong>{result.status === "queued" ? "Queued" : "Not sent"}</strong>{reason ? ` — ${reason}` : ""}. Cap USD {result.allowance.cap_usd}, resets {result.allowance.reset_period}; reserved USD {result.allowance.reserved_usd}, settled USD {result.allowance.settled_usd} this period. Manual editing stays fully available.</p>
          {job && (
            <p role="status">
              {job.state === "unavailable" ? <><strong>AI assistance unavailable</strong> — {job.reason}.</>
                : job.state === "waiting" ? <>Waiting for your workstation.</>
                : job.state === "running" ? <>Your workstation is working on it{job.attempts > 1 ? ` (attempt ${job.attempts})` : ""}.</>
                : job.state === "completed" ? <>Proposal ready{job.stale_draft ? " — the draft changed meanwhile; it will be reconciled, not applied" : ""} (assurance {job.assurance_tier ?? "—"}).</>
                : <><strong>No AI result</strong> — {job.state}{job.reason ? `: ${job.reason}` : ""}.</>}
              {job.availability.length > 0 && <small> Interruptions: {job.availability.map((e) => e.event).join(", ")}.</small>}
              {(job.state === "waiting" || job.state === "running" || job.state === "unavailable") && <>{" "}<button onClick={() => void cancel()}>Cancel request</button></>}
              {" "}Manual editing stays fully available.
            </p>
          )}
          <details><summary>Captured request (sha256 {result.request_sha256.slice(0, 12)}…)</summary><pre>{JSON.stringify(result.request, null, 2)}</pre></details>
        </div>
      )}
    </section>
  );
}
