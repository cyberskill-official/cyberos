import { currentUserId, sessionClient } from "@/db/server";
import { discoveryAiState } from "@/ui/outcomes";
import { Discovery } from "./Discovery";
import { notFound } from "next/navigation";
import { Shell } from "@/ui/Shell";

export default async function DiscoveryPage({ params }: { params: Promise<{ projectId: string; conversationId: string }> }) {
  const { projectId, conversationId } = await params;
  if (!(await currentUserId())) return <main><p>Sign in to continue.</p></main>;
  const db = await sessionClient();   // member-scoped read under RLS
  const { data: conv } = await db.from("conversations").select("id, intent, draft_id, drafts(current_version)").eq("id", conversationId).eq("project_id", projectId).maybeSingle();
  if (!conv) notFound();   // missing, or not readable under RLS (not a member): 404 either way (denial-page-status, 1A)
  const drafts = conv.drafts as unknown as { current_version: number } | { current_version: number }[] | null;
  const version = Array.isArray(drafts) ? drafts[0]?.current_version ?? 0 : drafts?.current_version ?? 0;
  // No inference profile is enabled in this wave (DEC-021 cap USD 0; ADR-005): state it, never fall back silently; a pause by the
  // approver is shown with its reason (spec section 13 row 1; REC-AUDIT-004 F-055).
  const { data: settings } = await db.from("project_settings").select("ai_paused, paused_reason").eq("project_id", projectId).maybeSingle();
  const aiState = discoveryAiState(settings as { ai_paused: boolean; paused_reason: string | null } | null);
  return (
    <Shell crumbs={[{ href: `/projects/${projectId}`, label: "Project" },
      { href: `/projects/${projectId}/drafts/${conv.draft_id as string}`, label: "Draft" }, { label: "Discovery" }]}>
      <h1>Discovery{conv.intent ? ` — ${conv.intent}` : ""}</h1>
      <Discovery conversationId={conversationId} draftId={conv.draft_id as string} draftVersion={version} aiState={aiState} pausedReason={settings?.ai_paused ? (settings.paused_reason as string | null) : null} />
    </Shell>
  );
}
