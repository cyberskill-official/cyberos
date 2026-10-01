"use client";
// Selected context picker (only this project's references; REQ-AI-06) and the inspectable outbound request
// (REQ-J02-03): the exact neutral request is shown with its hash, together with cap/reset and the refusal reason (§13).
import { useState } from "react";
import type { InferenceRequestResult } from "@/domain/inference";

const rid = () => crypto.randomUUID();
export function ContextAndRequest({ conversationId, draftId }: { conversationId: string; draftId: string }) {
  const [refType, setRefType] = useState<"draft" | "object">("draft");
  const [refId, setRefId] = useState(draftId);
  const [selections, setSelections] = useState<Array<{ id: string; refType: string; refId: string; sha: string }>>([]);
  const [result, setResult] = useState<InferenceRequestResult | null>(null);
  const [msg, setMsg] = useState("");

  async function add() {
    const r = await fetch(`/api/v1/conversations/${conversationId}/context`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ refType, refId, requestId: rid() }) });
    const b = await r.json();
    if (!r.ok) { setMsg(r.status === 404 ? "Not a reference of this project." : `Not selected: ${b.error}`); return; }
    setSelections((s) => [...s, { id: b.selection_id, refType, refId, sha: b.content_sha256 }]); setMsg("");
  }
  async function remove(id: string) {
    await fetch(`/api/v1/conversations/${conversationId}/context/${id}?requestId=${rid()}`, { method: "DELETE" });
    setSelections((s) => s.filter((x) => x.id !== id));
  }
  async function request() {
    const r = await fetch(`/api/v1/inference/requests`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversationId, profileId: null, requestId: rid() }) });
    setResult(await r.json());
  }
  const reason = result?.reason === "cap" ? "the shared allowance cap would be exceeded" : result?.reason === "profile_unavailable" ? "no enabled profile is eligible for this project" : null;

  return (
    <section aria-labelledby="c-title">
      <h2 id="c-title">Selected context (sent to AI, nothing else)</h2>
      <p>
        <select value={refType} onChange={(e) => setRefType(e.target.value as "draft" | "object")}><option value="draft">draft</option><option value="object">attachment (sha256)</option></select>{" "}
        <input value={refId} onChange={(e) => setRefId(e.target.value)} style={{ width: "55%" }} />{" "}
        <button onClick={() => void add()}>Select</button> {msg}
      </p>
      <ul>{selections.map((s) => <li key={s.id}><code>{s.refType}:{s.refId}</code> <small>{s.sha.slice(0, 12)}…</small> <button onClick={() => void remove(s.id)}>Remove</button></li>)}</ul>
      <p><button onClick={() => void request()}>Compose AI request (inspect before anything is sent)</button></p>
      {result && (
        <div style={{ border: "1px solid #6b7280", padding: ".75rem 1rem", borderRadius: 8 }}>
          <p><strong>{result.status === "queued" ? "Queued" : "Not sent"}</strong>{reason ? ` — ${reason}` : ""}. Cap USD {result.allowance.cap_usd}, resets {result.allowance.reset_period}; reserved USD {result.allowance.reserved_usd}, settled USD {result.allowance.settled_usd} this period. Manual editing stays fully available.</p>
          <details><summary>Captured request (sha256 {result.request_sha256.slice(0, 12)}…)</summary><pre>{JSON.stringify(result.request, null, 2)}</pre></details>
        </div>
      )}
    </section>
  );
}
