"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid, type ApiResult } from "@/ui/api";
import { Panel } from "@/ui/Shell";
import { EXPORT_WARNING, ExportSummary, type ExportManifest } from "@/ui/ExportSummary";
const TEMPLATE = JSON.stringify({ spec_set: { title: "", text: "" }, policy_version: "CONST-SDD-001 v0.1", adr_refs: [], criteria: [{ id: "AC-xx", text: "", check: "" }], plan: { text: "" }, tasks: [{ id: "T-xx", criteria: ["AC-xx"] }], open_inputs: [], attachments: [] }, null, 2);
export function PackageActions({ projectId, packageId, isApprover, authorization, currentApproved, revisions }: {
  projectId: string; packageId: string; isApprover: boolean; authorization: string; currentApproved: string | null; revisions: Array<{ id: string; rev: number; status: string }>;
}) {
  const router = useRouter();
  const [content, setContent] = useState(TEMPLATE); const [pred, setPred] = useState(currentApproved ?? ""); const [task, setTask] = useState(""); const [status, setStatus] = useState("in progress"); const [note, setNote] = useState(""); const [reason, setReason] = useState(""); const [lesson, setLesson] = useState(""); const [msg, setMsg] = useState("");
  const [exported, setExported] = useState<{ id: string; manifest: ExportManifest } | null>(null);
  const run = async (p: Promise<ApiResult>, okMsg = "") => { const r = await p; setMsg(r.ok ? okMsg : `Refused (${r.status}): ${r.data?.error} ${r.data?.message ?? ""}`); if (r.ok) router.refresh(); return r; };
  async function newRevision() {
    let c: unknown; try { c = JSON.parse(content); } catch { setMsg("Content must be valid JSON"); return; }
    const r = await run(api(`/api/v1/packages/${packageId}/revisions`, { predecessorId: pred || null, content: c, requestId: rid() }), "Revision created (unapproved).");
    if (r.ok) router.push(`/projects/${projectId}/packages/${packageId}/revisions/${r.data.revision_id}`);
  }
  async function exportArchive() {
    const r = await api(`/api/v1/exports`, { kind: "project-archive", scope: { projectId }, requestId: rid() });
    if (!r.ok) { setMsg(`Refused (${r.status}): ${r.data?.error} ${r.data?.message ?? ""}`); return; }
    setExported({ id: r.data.export_id, manifest: r.data.manifest });   // what it contains, shown on screen (REC-AUDIT-004 F-060)
    download(`project-archive-${r.data.export_id}.json`, r.data); router.refresh();
  }
  return (
    <>
      <Panel title="New revision (predecessor = the revision you are editing)">
        <p>Predecessor: <select value={pred} onChange={(e) => setPred(e.target.value)}><option value="">none (first revision)</option>{revisions.map((r) => <option key={r.id} value={r.id}>#{r.rev} ({r.status})</option>)}</select></p>
        <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={14} style={{ width: "100%", fontFamily: "monospace" }} />
        <p><button onClick={() => void newRevision()}>Create revision</button></p>
      </Panel>
      <Panel title="Report progress (members)">
        <p><input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Task id (T-…)" /> <select value={status} onChange={(e) => setStatus(e.target.value)}>{["not started", "in progress", "blocked", "reported complete"].map((s) => <option key={s}>{s}</option>)}</select>{" "}
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Evidence / note" style={{ width: "40%" }} /> <button onClick={() => void run(api(`/api/v1/packages/${packageId}/progress`, { taskRef: task || null, status, note: note || null, revisionId: currentApproved, requestId: rid() }), "Progress reported.")}>Report</button></p>
      </Panel>
      {isApprover && (
        <Panel title="Authorization (approver only; separate from progress)">
          <p><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" />{" "}
            {authorization === "active" ? <button onClick={() => void run(api(`/api/v1/packages/${packageId}/authorization`, { state: "paused", reason, requestId: rid() }), "Paused.")}>Pause</button>
              : <button onClick={() => void run(api(`/api/v1/packages/${packageId}/authorization`, { state: "active", reason, requestId: rid() }), "Resumed.")}>Resume</button>}{" "}
            <button onClick={() => void exportArchive()}>Export complete project archive</button></p>
          <p><small>Scope: the whole project (revisions, decisions, reviews, draft versions, history and bound attachments). {EXPORT_WARNING}</small></p>
          {exported && <ExportSummary manifest={exported.manifest} exportId={exported.id} />}
        </Panel>
      )}
      <Panel title="Record a lesson (becomes a proposal, never an edit)">
        <p><input value={lesson} onChange={(e) => setLesson(e.target.value)} style={{ width: "70%" }} /> <button onClick={() => void run(api(`/api/v1/projects/${projectId}/lessons`, { packageId, revisionId: currentApproved, text: lesson, requestId: rid() }), "Lesson proposed.").then(() => setLesson(""))} disabled={!lesson.trim()}>Propose</button></p>
      </Panel>
      {msg && <p role="status">{msg}</p>}
    </>
  );
}
export function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }); const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
