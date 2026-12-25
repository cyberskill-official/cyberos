"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/ui/announce";
import { ENDED_TEXT_KEPT } from "@/ui/refusal";
import { pageStateMoved } from "@/ui/outcomes";
import { PRIMARY } from "@/ui/primary";
// The project's creation controls (T-UX01-05; REQ-UI-03 (3) and (6)): "Start a draft" is the Work tab's primary action and opens the
// new draft; a package can still be started without a draft, as before, from the secondary control. Discovery starts on the draft's
// own screen (its Discover tab) and a package from a draft on the draft's screen. Each result is announced (T-QUAL01-06); the area is
// busy while a request is in flight (REC-AUDIT-005 db-delivery-2#5). The requests are the same as before (REQ-UI-06).
export function StartDraft({ projectId }: { projectId: string }) {
  const router = useRouter(); const [title, setTitle] = useState("");
  const { run, busy, region } = useAction({ refreshAfter: pageStateMoved, ended: ENDED_TEXT_KEPT });
  return (
    <div>
      <p><label>Title of the new draft <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New draft title" /></label>{" "}
        <button {...PRIMARY} onClick={() => void run({ url: `/api/v1/projects/${projectId}/drafts`, key: "draft-create", body: { title } }, `Draft "${title}" created.`,
          { refresh: false, leaves: true, onOk: (r) => router.push(`/projects/${projectId}/drafts/${r.data.draft_id as string}`) })} disabled={busy || !title.trim()}>Start a draft</button></p>
      {region}
    </div>
  );
}

export function StartPackage({ projectId }: { projectId: string }) {
  const router = useRouter(); const [pkg, setPkg] = useState("");
  const { run, busy, region } = useAction({ refreshAfter: pageStateMoved, ended: ENDED_TEXT_KEPT });
  return (
    <div>
      <p><label>Title of the new package <input value={pkg} onChange={(e) => setPkg(e.target.value)} placeholder="New package title" /></label>{" "}
        <button onClick={() => void run({ url: `/api/v1/projects/${projectId}/packages`, key: "package-create", body: { title: pkg } }, `Package "${pkg}" created.`,
          { refresh: false, leaves: true, onOk: (r) => router.push(`/projects/${projectId}/packages/${r.data.package_id as string}`) })} disabled={busy || !pkg.trim()}>Start a package without a draft</button></p>
      {region}
    </div>
  );
}
