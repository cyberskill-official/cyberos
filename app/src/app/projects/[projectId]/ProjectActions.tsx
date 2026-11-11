"use client";
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { selectedDraft } from "@/ui/outcomes";
export function ProjectActions({ projectId, drafts }: { projectId: string; drafts: Array<{ id: string; title: string }> }) {
  const [title, setTitle] = useState(""); const [pkg, setPkg] = useState(""); const [picked, setDraft] = useState(drafts[0]?.id ?? ""); const draft = selectedDraft(picked, drafts); const [intent, setIntent] = useState("");
  // each result is announced (T-QUAL01-06): a success names what was created, since the cleared field disables its button;
  // the area is busy while a request is in flight (REC-AUDIT-005 db-delivery-2#5)
  const { run, busy, region } = useAction();
  return (
    <div className="app-stack">
      <p><input aria-label="New draft title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New draft title" /> <button onClick={() => void run({ url: `/api/v1/projects/${projectId}/drafts`, body: { title } }, `Draft "${title}" created.`, { onOk: () => setTitle("") })} disabled={busy || !title.trim()}>Create draft</button></p>
      <p><select aria-label="Draft to discover from" value={draft} onChange={(e) => setDraft(e.target.value)}>{drafts.map((d) => <option key={d.id} value={d.id}>{d.title || d.id}</option>)}</select>{" "}
        <input aria-label="Intent" value={intent} onChange={(e) => setIntent(e.target.value)} placeholder="Intent" /> <button onClick={() => void run({ url: `/api/v1/projects/${projectId}/conversations`, body: { draftId: draft, intent } }, "Discovery started.")} disabled={busy || !draft}>Start discovery</button></p>
      <p><input aria-label="New package title" value={pkg} onChange={(e) => setPkg(e.target.value)} placeholder="New package title" /> <button onClick={() => void run({ url: `/api/v1/projects/${projectId}/packages`, body: { title: pkg } }, `Package "${pkg}" created.`, { onOk: () => setPkg("") })} disabled={busy || !pkg.trim()}>Create package</button></p>
      {region}
    </div>
  );
}
