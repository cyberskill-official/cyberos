"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/ui/announce";
import { ENDED_TEXT_KEPT } from "@/ui/refusal";
import { PRIMARY } from "@/ui/primary";
// The draft workspace's creation controls (T-UX01-05; REQ-UI-03 (6), REQ-UI-04): start a discovery of this draft, which opens it;
// make a package from this draft: the package title is asked here, the existing create-package request is sent, and the package's
// new-revision form opens filled from the draft by the existing fill (REQ-J03-05); the person still reviews and submits the revision.
// Both controls stay busy after a success until the new page opens (`leaves`, REC-AUDIT-006 UI-4): a second click cannot create a
// second conversation or package while the navigation is in progress.

/** Whether the editor holds the screen's one primary act right now (an open save conflict, or the save that reconciles it), so
 *  "Make a package from this draft" yields it (REQ-UI-03 (3); F-UX-08). One state shared by the editor and the package control. */
/** `saved`: a save with content succeeded in this view, so the draft has content now although the page was rendered before it
 *  (T-DAY01-09, REQ-DAY-10: Save no longer stays primary after the first save). */
const EditorHolds = createContext<{ holds: boolean; setHolds: (v: boolean) => void; saved: boolean; setSaved: (v: boolean) => void }>(
  { holds: false, setHolds: () => {}, saved: false, setSaved: () => {} });
export function DraftPrimary({ initial, children }: { initial: boolean; children: ReactNode }) {
  const [holds, setHolds] = useState(initial);
  const [saved, setSaved] = useState(false);
  return <EditorHolds.Provider value={{ holds, setHolds, saved, setSaved }}>{children}</EditorHolds.Provider>;
}
export const useEditorHolds = () => useContext(EditorHolds);
/** The one primary act of the Write tab: an open conflict's way on; else the save that reconciles it, or Save while the draft has
 *  no content; else making a package once it has content; at most one, whatever the editor's state (F-UX-08). */
export function draftPrimary(x: { hasContent: boolean; conflict: boolean; continued: boolean }): "conflict" | "save" | "package" {
  return x.conflict ? "conflict" : x.continued || !x.hasContent ? "save" : "package";
}

export function StartDiscovery({ projectId, draftId, primary = false }: { projectId: string; draftId: string; primary?: boolean }) {
  const router = useRouter(); const [intent, setIntent] = useState("");
  const { run, busy, region } = useAction({ ended: ENDED_TEXT_KEPT });
  return (
    <div>
      <p><label>What should the discovery find out? <input value={intent} onChange={(e) => setIntent(e.target.value)} placeholder="Intent" /></label>{" "}
        <button {...(primary ? PRIMARY : {})} disabled={busy} onClick={() => void run({ url: `/api/v1/projects/${projectId}/conversations`, key: "discovery-start", body: { draftId, intent } }, "Discovery started.",
          { refresh: false, leaves: true, onOk: (r) => router.push(`/projects/${projectId}/discovery/${r.data.conversation_id as string}`) })}>Start a discovery</button></p>
      {region}
    </div>
  );
}

export function MakePackage({ projectId, draftId, primary = false }: { projectId: string; draftId: string; primary?: boolean }) {
  const router = useRouter(); const [title, setTitle] = useState("");
  const { run, busy, region } = useAction({ ended: ENDED_TEXT_KEPT });
  const { holds, saved } = useEditorHolds();
  return (
    <div>
      <p><label>Package title <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New package title" /></label>{" "}
        <button {...((primary || saved) && !holds ? PRIMARY : {})} disabled={busy || !title.trim()} onClick={() => void run({ url: `/api/v1/projects/${projectId}/packages`, key: "package-create", body: { title } },
          `Package "${title}" created; its first revision is filled from this draft.`,
          { refresh: false, leaves: true, onOk: (r) => router.push(`/projects/${projectId}/packages/${r.data.package_id as string}?fromDraft=${draftId}#new-revision`) })}>Make a package from this draft</button></p>
      {region}
    </div>
  );
}
