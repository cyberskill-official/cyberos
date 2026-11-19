"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/ui/announce";
// The draft workspace's creation controls (T-UX01-05; REQ-UI-03 (6), REQ-UI-04): start a discovery of this draft, which opens it;
// make a package from this draft: the package title is asked here, the existing create-package request is sent, and the package's
// new-revision form opens filled from the draft by the existing fill (REQ-J03-05); the person still reviews and submits the revision.
const PRIMARY = { className: "cs-button", "data-variant": "primary", "data-primary-action": true } as const;

export function StartDiscovery({ projectId, draftId, primary = false }: { projectId: string; draftId: string; primary?: boolean }) {
  const router = useRouter(); const [intent, setIntent] = useState("");
  const { run, busy, region } = useAction();
  return (
    <div>
      <p><label>What should the discovery find out? <input value={intent} onChange={(e) => setIntent(e.target.value)} placeholder="Intent" /></label>{" "}
        <button {...(primary ? PRIMARY : {})} disabled={busy} onClick={() => void run({ url: `/api/v1/projects/${projectId}/conversations`, body: { draftId, intent } }, "Discovery started.",
          { refresh: false, onOk: (r) => router.push(`/projects/${projectId}/discovery/${r.data.conversation_id as string}`) })}>Start a discovery</button></p>
      {region}
    </div>
  );
}

export function MakePackage({ projectId, draftId, primary = false }: { projectId: string; draftId: string; primary?: boolean }) {
  const router = useRouter(); const [title, setTitle] = useState("");
  const { run, busy, region } = useAction();
  return (
    <div>
      <p><label>Package title <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New package title" /></label>{" "}
        <button {...(primary ? PRIMARY : {})} disabled={busy || !title.trim()} onClick={() => void run({ url: `/api/v1/projects/${projectId}/packages`, body: { title } },
          `Package "${title}" created; its first revision is filled from this draft.`,
          { refresh: false, onOk: (r) => router.push(`/projects/${projectId}/packages/${r.data.package_id as string}?fromDraft=${draftId}#new-revision`) })}>Make a package from this draft</button></p>
      {region}
    </div>
  );
}
