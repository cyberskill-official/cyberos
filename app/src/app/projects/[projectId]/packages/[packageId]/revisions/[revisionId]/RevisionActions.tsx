"use client";
// Readiness, attribution, exact-subject review, Gate 1 (spec §6; §13 "stale client on a decision": the decision is refused
// and the current subject shown — never substituted), exports of the approved revision.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { Panel, sha } from "@/ui/Shell";
import { download } from "../../PackageActions";

export type RevisionView = {
  revision: { id: string; package_id: string; project_id: string; rev: number; status: string; predecessor_id: string | null; content_sha256: string; ready_at: string | null };
  content: unknown; is_approver: boolean; actor_contributed: boolean; readiness_blockers: string[];
  contributions: Array<{ id: string; human_id: string; email: string; kind: string; agent_label: string | null }>;
  reviews: Array<{ id: string; reviewer_id: string; examined: string; findings: unknown[]; blocking_count: number; subject_sha256: string; at: string }>;
  decisions: Array<{ id: string; gate: number; verdict: string; actor_id: string; decided_at: string; subject_sha256: string }>;
  current_approved_revision: string | null; members: Array<{ user_id: string; email: string }>;
};

export function RevisionActions({ projectId, packageId, view: v, actorId }: { projectId: string; packageId: string; view: RevisionView; actorId: string }) {
  const router = useRouter(); const rev = v.revision; const subject = rev.content_sha256;   // the digest this client loaded — cited on every decision
  const [human, setHuman] = useState(actorId); const [kind, setKind] = useState("authored"); const [agent, setAgent] = useState("");
  const [examined, setExamined] = useState(""); const [blocking, setBlocking] = useState(0); const [findings, setFindings] = useState("");
  const [msg, setMsg] = useState(""); const [stale, setStale] = useState<{ message: string; current?: string } | null>(null); const [decided, setDecided] = useState<any>(null);
  const run = async (p: Promise<{ ok: boolean; status: number; data: any }>, okMsg = "") => { const r = await p; setMsg(r.ok ? okMsg : `Refused (${r.status}): ${r.data?.error} ${r.data?.message ?? ""}`); if (r.ok) router.refresh(); return r; };

  async function approve() {
    setStale(null); setDecided(null);
    const r = await api(`/api/v1/revisions/${rev.id}/approve`, { subjectSha256: subject, requestId: rid() });
    if (r.status === 412) {   // stale client: show the current subject, do not substitute
      const cur = await api(`/api/v1/revisions/${rev.id}/trace`);
      setStale({ message: r.data?.message ?? "subject changed", current: cur.data?.revision?.content_sha256 }); return;
    }
    if (r.status === 409) { setDecided(r.data); return; }
    if (!r.ok) { setMsg(`Refused (${r.status}): ${r.data?.error} ${r.data?.message ?? ""}`); return; }
    setMsg(`Gate 1 approved. Decision ${r.data.decision_id} on subject ${subject.slice(0, 12)}…`); router.refresh();
  }
  async function exportBundle() {
    const r = await api(`/api/v1/exports`, { kind: "task-bundle", scope: { revisionId: rev.id }, requestId: rid() });
    if (!r.ok) { setMsg(`Refused (${r.status}): ${r.data?.error} ${r.data?.message ?? ""}`); return; }
    download(`task-bundle-${r.data.export_id}.json`, r.data); router.refresh();
  }
  const reviewedByOther = v.reviews.some((r) => r.subject_sha256 === subject && r.reviewer_id !== actorId);
  const canReview = !v.is_approver && rev.status === "ready";

  return (
    <>
      <Panel title="Readiness (checks add no gate)">
        {v.readiness_blockers.length ? <ul>{v.readiness_blockers.map((b) => <li key={b}>{b}</li>)}</ul> : <p>All readiness checks pass.</p>}
        {rev.status === "draft" && <button onClick={() => void run(api(`/api/v1/revisions/${rev.id}/ready`, { subjectSha256: subject, requestId: rid() }), "Marked ready.")} disabled={v.readiness_blockers.length > 0}>Mark ready for Gate 1</button>}
        {rev.ready_at && <p>Ready since {new Date(rev.ready_at).toLocaleString()}</p>}
      </Panel>
      <Panel title="Accountable contributors (humans; agent identity is not attribution)">
        <ul>{v.contributions.map((c) => <li key={c.id}>{c.email} — {c.kind}{c.agent_label ? ` (via ${c.agent_label})` : ""}</li>)}</ul>
        {rev.status !== "approved" && rev.status !== "superseded" && <p>
          <select value={human} onChange={(e) => setHuman(e.target.value)}>{v.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}</select>{" "}
          <select value={kind} onChange={(e) => setKind(e.target.value)}><option>authored</option><option>applied</option><option>directed</option></select>{" "}
          <input value={agent} onChange={(e) => setAgent(e.target.value)} placeholder="Agent used (optional)" />{" "}
          <button onClick={() => void run(api(`/api/v1/revisions/${rev.id}/contributions`, { humanId: human, kind, agentLabel: agent || null, requestId: rid() }), "Contribution declared.")}>Declare</button></p>}
      </Panel>
      <Panel title="Exact-subject review (a member other than the approver)">
        <ul>{v.reviews.map((r) => <li key={r.id}>{v.members.find((m) => m.user_id === r.reviewer_id)?.email ?? r.reviewer_id}: examined "{r.examined}" — blocking findings {r.blocking_count} on {sha(r.subject_sha256)}{r.subject_sha256 !== subject ? " (different subject)" : ""}</li>)}</ul>
        {canReview && <p>
          <input value={examined} onChange={(e) => setExamined(e.target.value)} placeholder="What you examined (files, sections, hashes)" style={{ width: "50%" }} />{" "}
          <input type="number" min={0} value={blocking} onChange={(e) => setBlocking(Number(e.target.value))} style={{ width: "4rem" }} /> blocking{" "}
          <input value={findings} onChange={(e) => setFindings(e.target.value)} placeholder="Findings (JSON array, optional)" />{" "}
          <button onClick={() => { let f: unknown[] = []; if (findings.trim()) { try { f = JSON.parse(findings); } catch { setMsg("Findings must be a JSON array"); return; } } void run(api(`/api/v1/revisions/${rev.id}/reviews`, { subjectSha256: subject, examined, findings: f, blocking, requestId: rid() }), "Review recorded."); }} disabled={!examined.trim()}>Record review</button></p>}
      </Panel>
      <Panel title="Gate 1">
        <ul>{v.decisions.map((d) => <li key={d.id}>Gate {d.gate} <strong>{d.verdict}</strong> by {v.members.find((m) => m.user_id === d.actor_id)?.email ?? d.actor_id} at {new Date(d.decided_at).toLocaleString()} on {sha(d.subject_sha256)}</li>)}</ul>
        {v.is_approver && rev.status === "ready" && (
          <p>{v.actor_contributed && !reviewedByOther && <span>You contributed to this subject: a review by another member is required first (C-11). </span>}
            <button onClick={() => void approve()}>Approve exact subject {subject.slice(0, 12)}… (Gate 1)</button></p>)}
        {!v.is_approver && rev.status === "ready" && <p>Awaiting the designated approver.</p>}
        {stale && <div role="alert" style={{ border: "1px solid #b45309", padding: ".75rem", borderRadius: 8 }}>
          <strong>Decision refused — your view is out of date.</strong> {stale.message}. You cited <code>{subject.slice(0, 12)}…</code>; the current subject is <code>{(stale.current ?? "").slice(0, 12)}…</code>. Nothing was substituted. <button onClick={() => router.refresh()}>Reload the current subject</button></div>}
        {decided && <div role="alert"><strong>Already decided:</strong> {decided.verdict} by {decided.actor_id} at {decided.decided_at}. Retries manufacture nothing.</div>}
      </Panel>
      {rev.status === "approved" && <Panel title="Export"><p><button onClick={() => void exportBundle()}>Download task bundle (identified; matches this approved revision)</button></p></Panel>}
      {msg && <p role="status">{msg}</p>}
    </>
  );
}
