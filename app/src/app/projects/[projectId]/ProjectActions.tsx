"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid, type ApiResult } from "@/ui/api";
import { useActionStatus } from "@/ui/announce";
import { selectedDraft } from "@/ui/outcomes";
import { refusal } from "@/ui/refusal";
export function ProjectActions({ projectId, drafts }: { projectId: string; drafts: Array<{ id: string; title: string }> }) {
  const router = useRouter(); const [title, setTitle] = useState(""); const [pkg, setPkg] = useState(""); const [picked, setDraft] = useState(drafts[0]?.id ?? ""); const draft = selectedDraft(picked, drafts); const [intent, setIntent] = useState(""); const s = useActionStatus(router);
  // each result is announced (T-QUAL01-06): a success names what was created, since the cleared field disables its button
  const run = async (p: Promise<ApiResult>, ok: string) => { s.begin(); const r = await p; if (r.ok) s.say(ok, { refresh: true }); else s.fail(refusal(r)); return r; };
  return (
    <div style={{ display: "grid", gap: ".5rem" }}>
      <p><input aria-label="New draft title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New draft title" /> <button onClick={() => void run(api(`/api/v1/projects/${projectId}/drafts`, { title, requestId: rid() }), `Draft "${title}" created.`).then((r) => { if (r.ok) setTitle(""); })} disabled={!title.trim()}>Create draft</button></p>
      <p><select aria-label="Draft to discover from" value={draft} onChange={(e) => setDraft(e.target.value)}>{drafts.map((d) => <option key={d.id} value={d.id}>{d.title || d.id}</option>)}</select>{" "}
        <input aria-label="Intent" value={intent} onChange={(e) => setIntent(e.target.value)} placeholder="Intent" /> <button onClick={() => void run(api(`/api/v1/projects/${projectId}/conversations`, { draftId: draft, intent, requestId: rid() }), "Discovery started.")} disabled={!draft}>Start discovery</button></p>
      <p><input aria-label="New package title" value={pkg} onChange={(e) => setPkg(e.target.value)} placeholder="New package title" /> <button onClick={() => void run(api(`/api/v1/projects/${projectId}/packages`, { title: pkg, requestId: rid() }), `Package "${pkg}" created.`).then((r) => { if (r.ok) setPkg(""); })} disabled={!pkg.trim()}>Create package</button></p>
      {s.region}
    </div>
  );
}
