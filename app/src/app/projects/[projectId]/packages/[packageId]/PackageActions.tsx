"use client";
import { useState } from "react";
import { PROGRESS_STATUSES } from "@/domain/packages";
import { api, rid } from "@/ui/api";
import { useAction } from "@/ui/announce";
import { Panel } from "@/ui/Shell";
import { downloadZip } from "@/ui/zip";
import { refusal } from "@/ui/refusal";
import { EXPORT_WARNING, ExportSummary, type ExportManifest } from "@/ui/ExportSummary";
export function PackageActions({ projectId, packageId, isApprover, authorization, currentApproved }: {
  projectId: string; packageId: string; isApprover: boolean; authorization: string; currentApproved: string | null;
}) {
  const [task, setTask] = useState(""); const [status, setStatus] = useState("in progress"); const [note, setNote] = useState(""); const [reason, setReason] = useState(""); const [lesson, setLesson] = useState("");
  const { run, guard, busy, region, s } = useAction({ lead: "Not done: " });   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  const [exported, setExported] = useState<{ id: string; manifest: ExportManifest } | null>(null);
  const exportArchive = () => guard(async () => {
    s.begin();
    const r = await api(`/api/v1/exports`, { kind: "project-archive", scope: { projectId }, requestId: rid() });
    if (!r.ok) { s.fail(refusal(r, "Not exported: ")); return; }
    setExported({ id: r.data.export_id, manifest: r.data.manifest });   // what it contains, shown on screen (REC-AUDIT-004 F-060)
    downloadZip(`project-archive-${r.data.export_id}`, r.data); s.say("Project archive exported; its contents are listed above.", { refresh: true });
  });
  return (
    <>
      <Panel title="Report progress (members)">
        <p><input aria-label="Task id" value={task} onChange={(e) => setTask(e.target.value)} placeholder="Task id (T-…)" /> <select aria-label="Progress status" value={status} onChange={(e) => setStatus(e.target.value)}>{PROGRESS_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>{" "}
          <input aria-label="Evidence or note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Evidence / note" className="app-w-md" /> <button disabled={busy} onClick={() => void run({ url: `/api/v1/packages/${packageId}/progress`, body: { taskRef: task || null, status, note: note || null, revisionId: currentApproved } }, "Progress reported.")}>Report</button></p>
      </Panel>
      {isApprover && (
        <Panel title="Authorization (approver only; separate from progress)">
          <p><input aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" />{" "}
            {authorization === "active" ? <button disabled={busy} onClick={() => void run({ url: `/api/v1/packages/${packageId}/authorization`, body: { state: "paused", reason } }, "Paused.")}>Pause</button>
              : <button disabled={busy} onClick={() => void run({ url: `/api/v1/packages/${packageId}/authorization`, body: { state: "active", reason } }, "Resumed.")}>Resume</button>}{" "}
            <button disabled={busy} onClick={() => void exportArchive()}>Export complete project archive</button></p>
          <p><small>Scope: the whole project (revisions, decisions, reviews, draft versions and history). Bound attachments are listed by SHA-256; their bytes are not included. {EXPORT_WARNING}</small></p>
          {exported && <ExportSummary manifest={exported.manifest} exportId={exported.id} />}
        </Panel>
      )}
      <Panel title="Record a lesson (becomes a proposal, never an edit)">
        <p><input aria-label="Lesson" value={lesson} onChange={(e) => setLesson(e.target.value)} className="app-w-md" /> <button onClick={() => void run({ url: `/api/v1/projects/${projectId}/lessons`, body: { packageId, revisionId: currentApproved, text: lesson } }, "Lesson proposed.", { onOk: () => setLesson("") })} disabled={busy || !lesson.trim()}>Propose</button></p>
      </Panel>
      {region}
    </>
  );
}

