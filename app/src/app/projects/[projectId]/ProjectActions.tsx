"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid, type ApiResult } from "@/ui/api";
import { selectedDraft } from "@/ui/outcomes";
export function ProjectActions({ projectId, drafts }: { projectId: string; drafts: Array<{ id: string; title: string }> }) {
  const router = useRouter(); const [title, setTitle] = useState(""); const [pkg, setPkg] = useState(""); const [picked, setDraft] = useState(drafts[0]?.id ?? ""); const draft = selectedDraft(picked, drafts); const [intent, setIntent] = useState(""); const [msg, setMsg] = useState("");
  const run = async (p: Promise<ApiResult>) => { const r = await p; setMsg(r.ok ? "" : `Refused: ${r.data?.error} ${r.data?.message ?? ""}`); if (r.ok) router.refresh(); return r; };
  return (
    <div style={{ display: "grid", gap: ".5rem" }}>
      <p><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New draft title" /> <button onClick={() => void run(api(`/api/v1/projects/${projectId}/drafts`, { title, requestId: rid() })).then(() => setTitle(""))} disabled={!title.trim()}>Create draft</button></p>
      <p><select value={draft} onChange={(e) => setDraft(e.target.value)}>{drafts.map((d) => <option key={d.id} value={d.id}>{d.title || d.id}</option>)}</select>{" "}
        <input value={intent} onChange={(e) => setIntent(e.target.value)} placeholder="Intent" /> <button onClick={() => void run(api(`/api/v1/projects/${projectId}/conversations`, { draftId: draft, intent, requestId: rid() }))} disabled={!draft}>Start discovery</button></p>
      <p><input value={pkg} onChange={(e) => setPkg(e.target.value)} placeholder="New package title" /> <button onClick={() => void run(api(`/api/v1/projects/${projectId}/packages`, { title: pkg, requestId: rid() })).then(() => setPkg(""))} disabled={!pkg.trim()}>Create package</button></p>
      {msg && <p role="alert">{msg}</p>}
    </div>
  );
}
