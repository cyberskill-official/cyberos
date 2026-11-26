"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/ui/announce";
// The draft workspace's creation controls (T-UX01-05; REQ-UI-03 (6), REQ-UI-04): start a discovery of this draft, which opens it;
// make a package from this draft: the package title is asked here, the existing create-package request is sent, and the package's
// new-revision form opens filled from the draft by the existing fill (REQ-J03-05); the person still reviews and submits the revision.
const PRIMARY = { className: "cs-button", "data-variant": "primary", "data-primary-action": true } as const;

/** Whether the editor holds the screen's one primary act right now (an open save conflict, or the save that reconciles it), so
 *  "Make a package from this draft" yields it (REQ-UI-03 (3); F-UX-08). One state shared by the editor and the package control. */
const EditorHolds = createContext<{ holds: boolean; setHolds: (v: boolean) => void }>({ holds: false, setHolds: () => {} });
export function DraftPrimary({ initial, children }: { initial: boolean; children: ReactNode }) {
  const [holds, setHolds] = useState(initial);
  return <EditorHolds.Provider value={{ holds, setHolds }}>{children}</EditorHolds.Provider>;
}
export const useEditorHolds = () => useContext(EditorHolds);
/** The one primary act of the Write tab: an open conflict's way on; else the save that reconciles it, or Save while the draft has
 *  no content; else making a package once it has content; at most one, whatever the editor's state (F-UX-08). */
export function draftPrimary(x: { hasContent: boolean; conflict: boolean; continued: boolean }): "conflict" | "save" | "package" {
  return x.conflict ? "conflict" : x.continued || !x.hasContent ? "save" : "package";
}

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
  const { holds } = useEditorHolds();
  return (
    <div>
      <p><label>Package title <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New package title" /></label>{" "}
        <button {...(primary && draftPrimary({ hasContent: true, conflict: holds, continued: false }) === "package" ? PRIMARY : {})} disabled={busy || !title.trim()} onClick={() => void run({ url: `/api/v1/projects/${projectId}/packages`, body: { title } },
          `Package "${title}" created; its first revision is filled from this draft.`,
          { refresh: false, onOk: (r) => router.push(`/projects/${projectId}/packages/${r.data.package_id as string}?fromDraft=${draftId}#new-revision`) })}>Make a package from this draft</button></p>
      {region}
    </div>
  );
}
