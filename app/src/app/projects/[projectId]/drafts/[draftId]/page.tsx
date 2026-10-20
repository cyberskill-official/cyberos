import { currentUserId, sessionClient } from "@/db/server";
import { readDraft } from "@/domain/drafts";
import { DraftEditor } from "./DraftEditor";
import { notFound } from "next/navigation";
import { Shell } from "@/ui/Shell";

export default async function DraftPage({ params }: { params: Promise<{ projectId: string; draftId: string }> }) {
  const { projectId, draftId } = await params;
  if (!(await currentUserId())) return <main><p>Sign in to continue.</p></main>;
  let draft;
  try { draft = await readDraft(await sessionClient(), projectId, draftId); }
  catch { notFound(); }   // missing, or not readable under RLS (not a member): 404 either way (denial-page-status, 1A)
  return (
    <Shell crumbs={[{ href: `/projects/${projectId}`, label: "Project" }, { label: draft.title || "Untitled draft" }]}>
      <h1>{draft.title || "Untitled draft"}</h1>
      <DraftEditor projectId={projectId} draftId={draftId} initialVersion={draft.current_version}
        initialContent={(draft.current?.content as Record<string, unknown>) ?? {}} />
    </Shell>
  );
}
