"use client";
import { useState } from "react";
import { PROGRESS_STATUSES } from "@/domain/packages";
import { useAction } from "@/ui/announce";
import { ENDED_TEXT_KEPT } from "@/ui/refusal";
import { Panel } from "@/ui/Panel";
import { PRIMARY } from "@/ui/primary";
// The package screen's actions (T-UX01-06; plan §16): reporting progress and pausing or resuming external work on the Work tab,
// recording a lesson on the History tab. The complete project archive moved to the project's Records tab (T-UX01-05), with the same
// request. Each area is busy while a request is in flight (REC-AUDIT-005 db-delivery-2#5); the requests are as before (REQ-UI-06).
export function ProgressReport({ packageId, currentApproved }: { packageId: string; currentApproved: string | null }) {
  const [task, setTask] = useState(""); const [status, setStatus] = useState("in progress"); const [note, setNote] = useState("");
  const { run, busy, region } = useAction({ lead: "Not done: ", ended: ENDED_TEXT_KEPT });
  return (
    <div>
      <p><input aria-label="Task id" value={task} onChange={(e) => setTask(e.target.value)} placeholder="Task id (T-…)" /> <select aria-label="Progress status" value={status} onChange={(e) => setStatus(e.target.value)}>{PROGRESS_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>{" "}
        <input aria-label="Evidence or note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Evidence / note" className="app-w-md" /> <button disabled={busy} onClick={() => void run({ url: `/api/v1/packages/${packageId}/progress`, key: "progress", body: { taskRef: task || null, status, note: note || null, revisionId: currentApproved } }, "Progress reported.")}>Report the progress</button></p>
      {region}
    </div>
  );
}

export function ExternalWork({ packageId, authorization, primary = false }: { packageId: string; authorization: string; primary?: boolean }) {
  const [reason, setReason] = useState("");
  const { run, busy, region } = useAction({ lead: "Not done: ", ended: ENDED_TEXT_KEPT });
  const look = primary ? PRIMARY : {};
  return (
    <Panel title="External work" id="work">
      <p>Only the project approver pauses or resumes it. Pausing stops handoffs; progress and drafting continue.</p>
      <p><input aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" />{" "}
        {authorization === "active" ? <button disabled={busy} onClick={() => void run({ url: `/api/v1/packages/${packageId}/authorization`, key: "authorization-pause", stateful: true, body: { state: "paused", reason } }, "Paused.")}>Pause external work</button>
          : <button {...look} disabled={busy} onClick={() => void run({ url: `/api/v1/packages/${packageId}/authorization`, key: "authorization-resume", stateful: true, body: { state: "active", reason } }, "Resumed.")}>Resume external work</button>}</p>
      {region}
    </Panel>
  );
}

export function LessonForm({ projectId, packageId, currentApproved }: { projectId: string; packageId: string; currentApproved: string | null }) {
  const [lesson, setLesson] = useState("");
  const { run, busy, region } = useAction({ lead: "Not done: ", ended: ENDED_TEXT_KEPT });
  return (
    <div>
      <p><input aria-label="Lesson" value={lesson} onChange={(e) => setLesson(e.target.value)} className="app-w-md" /> <button onClick={() => void run({ url: `/api/v1/projects/${projectId}/lessons`, key: "lesson", body: { packageId, revisionId: currentApproved, text: lesson } }, "Lesson proposed.", { onOk: () => setLesson("") })} disabled={busy || !lesson.trim()}>Propose the lesson</button></p>
      {region}
    </div>
  );
}
