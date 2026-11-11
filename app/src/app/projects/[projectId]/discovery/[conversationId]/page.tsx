import { currentUserId, sessionClient } from "@/db/server";
import { discoveryAiState } from "@/ui/outcomes";
import { OPEN_PROPOSAL_STATUSES, type OpenProposalStatus } from "@/domain/discovery";
import { Discovery } from "./Discovery";
import { notFound } from "next/navigation";
import { Gate, Shell } from "@/ui/Shell";
import { UUID } from "@/domain/membership";

export default async function DiscoveryPage({ params }: { params: Promise<{ projectId: string; conversationId: string }> }) {
  const { projectId, conversationId } = await params;
  if (!(await currentUserId())) return <Gate state="signed-out" />;
  if (!UUID.test(projectId) || !UUID.test(conversationId)) notFound();   // a malformed id names no conversation (and is no query error)
  const db = await sessionClient();   // member-scoped read under RLS
  // a failed read reaches the error boundary, never "not found" (REC-AUDIT-005 ui-server-1#1)
  const { data: conv, error: convError } = await db.from("conversations").select("id, intent, draft_id, drafts(current_version)").eq("id", conversationId).eq("project_id", projectId).maybeSingle();
  if (convError) throw new Error(`discovery page: the conversation could not be read: ${convError.message}`);
  if (!conv) notFound();   // missing, or not readable under RLS (not a member): 404 either way (denial-page-status, 1A)
  const drafts = conv.drafts as unknown as { current_version: number } | { current_version: number }[] | null;
  const version = Array.isArray(drafts) ? drafts[0]?.current_version ?? 0 : drafts?.current_version ?? 0;
  // No inference profile is enabled in this wave (DEC-021 cap USD 0; ADR-005): state it, never fall back silently; a pause by the
  // approver is shown with its reason (spec section 13 row 1; REC-AUDIT-004 F-055).
  const { data: settings } = await db.from("project_settings").select("ai_paused, paused_reason").eq("project_id", projectId).maybeSingle();
  const aiState = discoveryAiState(settings as { ai_paused: boolean; paused_reason: string | null } | null);
  // The conversation's live selections, read with the filter create_inference_request composes with (this conversation, not
  // removed, oldest first), so the list shown is what a request sends, whoever selected it (AC-05; REC-AUDIT-005 H4). A failed
  // read is passed on as null, never as an empty list (an empty list would again show less than is sent): the context section
  // then says so and composes nothing, and the rest of the screen stays usable (spec section 13).
  const { data: sel, error: selError } = await db.from("context_selections").select("id, ref_type, ref_id, content_sha256")
    .eq("conversation_id", conversationId).is("removed_at", null).order("created_at");
  if (selError) console.error(`discovery page: the selected context could not be read: ${selError.message}`);
  // Every proposal of this conversation still to act on, proposed or conflicted, newest first (REQ-J02-02, REQ-J02-07; REC-AUDIT-005
  // H3 and db-discovery-ai-1#6): the screen offers a proposed AI one for editing and applying and each one for discarding, so none
  // stays out of reach. A failed read is passed on as null and stated, not shown as none. Two proposals stored at the same instant
  // are ordered by id, so the list is the same on every read.
  const { data: ps, error: psError } = await db.from("proposals").select("id, source, status, content, created_at")
    .eq("conversation_id", conversationId).in("status", [...OPEN_PROPOSAL_STATUSES]).order("created_at", { ascending: false }).order("id");
  if (psError) console.error(`discovery page: the proposals could not be read: ${psError.message}`);
  const proposals = psError ? null : (ps ?? []).map((x) => ({ id: x.id as string, source: x.source as "manual" | "ai", status: x.status as OpenProposalStatus,
    content: x.content as Record<string, unknown>, created_at: x.created_at instanceof Date ? x.created_at.toISOString() : String(x.created_at) }));
  const selections = selError ? null : (sel ?? []).map((x) => ({ id: x.id as string, refType: x.ref_type as string, refId: x.ref_id as string, sha: x.content_sha256 as string }));
  return (
    <Shell crumbs={[{ href: `/projects/${projectId}`, label: "Project" },
      { href: `/projects/${projectId}/drafts/${conv.draft_id as string}`, label: "Draft" }, { label: "Discovery" }]}>
      <h1>Discovery{conv.intent ? ` — ${conv.intent}` : ""}</h1>
      <Discovery conversationId={conversationId} draftId={conv.draft_id as string} draftVersion={version} aiState={aiState} pausedReason={settings?.ai_paused ? (settings.paused_reason as string | null) : null} selections={selections} proposals={proposals} />
    </Shell>
  );
}
