import { currentUserId, sessionClient } from "@/db/server";
import { readDraft } from "@/domain/drafts";
import { DraftEditor } from "./DraftEditor";
import { notFound } from "next/navigation";
import { Gate, Shell } from "@/ui/Shell";
import { trailNames, frameData } from "@/ui/load";
import { DomainError } from "@/domain/errors";

export default async function DraftPage({ params }: { params: Promise<{ projectId: string; draftId: string }> }) {
  const { projectId, draftId } = await params;
  const actorId = await currentUserId();
  if (!actorId) return <Gate state="signed-out" />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  let draft;
  try { draft = await readDraft(await sessionClient(), projectId, draftId, actorId); }
  // missing, or not readable under RLS (not a member): 404 either way (denial-page-status, 1A); a failed read reaches the error
  // boundary, never "not found" (REC-AUDIT-005 ui-server-1#1)
  catch (e) { if (e instanceof DomainError && e.code === "NOT_FOUND") notFound(); throw e; }
  const names = await trailNames(projectId);
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: names.project }, { href: `/projects/${projectId}/drafts/${draftId}`, label: draft.title || "Untitled draft" }]}>
      <h1>{draft.title || "Untitled draft"}</h1>
      <DraftEditor projectId={projectId} draftId={draftId} initialVersion={draft.current_version}
        initialContent={(draft.current?.content as Record<string, unknown>) ?? {}} initialConflict={draft.conflict} />
    </Shell>
  );
}
