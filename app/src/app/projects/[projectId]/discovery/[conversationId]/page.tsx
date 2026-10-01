import { currentUserId, sessionClient } from "@/db/server";
import { Discovery } from "./Discovery";

export default async function DiscoveryPage({ params }: { params: Promise<{ projectId: string; conversationId: string }> }) {
  const { projectId, conversationId } = await params;
  if (!(await currentUserId())) return <main><p>Sign in to continue.</p></main>;
  const db = await sessionClient();   // member-scoped read under RLS
  const { data: conv } = await db.from("conversations").select("id, intent, draft_id, drafts(current_version)").eq("id", conversationId).eq("project_id", projectId).maybeSingle();
  if (!conv) return <main><p>Not found.</p></main>;
  const drafts = conv.drafts as unknown as { current_version: number } | { current_version: number }[] | null;
  const version = Array.isArray(drafts) ? drafts[0]?.current_version ?? 0 : drafts?.current_version ?? 0;
  // No inference profile is enabled in this wave (DEC-021 cap USD 0; ADR-005): state it, never fall back silently.
  const aiState = { available: false as const, reason: "no evaluated profile is enabled for this project (shared cap USD 0)" };
  return (
    <main>
      <h1>Discovery{conv.intent ? ` — ${conv.intent}` : ""}</h1>
      <Discovery conversationId={conversationId} draftId={conv.draft_id as string} draftVersion={version} aiState={aiState} />
    </main>
  );
}
