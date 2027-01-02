import { currentUserId, sessionClient, transitionClient } from "@/db/server";
import { IN_FLIGHT_STATUSES, jobView } from "@/domain/inference";
import { discoveryAiState } from "@/ui/outcomes";
import { aiMissingStep } from "./missing";
import { OPEN_PROPOSAL_STATUSES, type OpenProposalStatus } from "@/domain/discovery";
import type { Source } from "@/domain/valueSets";
import { Discovery } from "./Discovery";
import { notFound } from "next/navigation";
import Link from "next/link";
import { PagePerson } from "@/ui/announce";
import { Gate, Shell } from "@/ui/Shell";
import { Tabs, draftTabs } from "@/ui/Tabs";
import { UUID } from "@/domain/membership";
import { loadView, trailNames, frameData } from "@/ui/load";
import { arrange } from "@/ui/roles";
import { offScreen } from "@/ui/ModuleOff";
import { discoveryName } from "@/ui/ItemList";

export default async function DiscoveryPage({ params }: { params: Promise<{ projectId: string; conversationId: string }> }) {
  const moduleOff = await offScreen("/projects/[projectId]/discovery/[conversationId]"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const { projectId, conversationId } = await params;
  const actorId = await currentUserId();
  if (!actorId) return <Gate state="signed-out" />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  if (!UUID.test(projectId) || !UUID.test(conversationId)) notFound();   // a malformed id names no conversation (and is no query error)
  const db = await sessionClient();   // member-scoped read under RLS
  // a failed read reaches the error boundary, never "not found" (REC-AUDIT-005 ui-server-1#1)
  const { data: conv, error: convError } = await db.from("conversations").select("id, intent, draft_id, created_at, drafts(current_version, title)").eq("id", conversationId).eq("project_id", projectId).maybeSingle();
  if (convError) throw new Error(`discovery page: the conversation could not be read: ${convError.message}`);
  if (!conv) notFound();   // missing, or not readable under RLS (not a member): 404 either way (denial-page-status, 1A)
  const drafts = conv.drafts as unknown as { current_version: number; title: string } | { current_version: number; title: string }[] | null;
  const draftRow = Array.isArray(drafts) ? drafts[0] : drafts;
  const version = draftRow?.current_version ?? 0;
  // the draft's name, the workspace's title (T-UX01-05): its own read under RLS, as the embedded row may carry only the version
  const { data: draftName } = await db.from("drafts").select("title").eq("id", conv.draft_id as string).maybeSingle();
  const draftTitle = (draftName?.title as string | undefined) || draftRow?.title || "Untitled draft";
  // AI unavailable is stated with its reason, never a silent fallback (spec section 13 row 1): a pause by the approver with its
  // reason, else no enabled default profile (REC-AUDIT-004 F-055, REC-AUDIT-005 db-gates-2#4). Read after the conversation, so a
  // foreign or missing one stays a 404; a failed profiles read counts as unavailable.
  const { data: settings } = await db.from("project_settings").select("ai_paused, paused_reason").eq("project_id", projectId).maybeSingle();
  const pf = await loadView<{ is_approver: boolean; profiles: Array<{ is_default: boolean; enabled: boolean }> }>("project_profiles_view", { p_project: projectId });
  const aiState = discoveryAiState(settings as { ai_paused: boolean; paused_reason: string | null } | null, "data" in pf ? pf.data.profiles : null);
  // the missing step and who takes it, with a link for that person (REQ-J01-07 (4)); the viewer's own roles only
  const { data: owner } = aiState.available ? { data: false } : await transitionClient().rpc("is_org_admin", { p_user: actorId });
  const missing = aiState.available ? null : aiMissingStep(settings as { ai_paused: boolean } | null, "data" in pf ? pf.data.profiles : null,
    { projectId, approver: "data" in pf && pf.data.is_approver, owner: owner === true });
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
  const proposals = psError ? null : (ps ?? []).map((x) => ({ id: x.id as string, source: x.source as Source, status: x.status as OpenProposalStatus,
    content: x.content as Record<string, unknown>, created_at: x.created_at instanceof Date ? x.created_at.toISOString() : String(x.created_at) }));
  // The conversation's AI request in flight, newest first (REC-AUDIT-005 db-discovery-ai-2#1, db-discovery-ai-3#0): the screen
  // follows it after a reload, with its state from the job route's own read and Cancel for its requester; before, it was known only
  // to the screen that sent it, and a reload left a request that could be neither followed nor cancelled.
  const { data: jobs, error: jobError } = await db.from("inference_jobs").select("id, created_by").eq("conversation_id", conversationId)
    .in("status", [...IN_FLIGHT_STATUSES]).order("created_at", { ascending: false }).order("id").limit(1);
  if (jobError) console.error(`discovery page: the AI request in flight could not be read: ${jobError.message}`);
  const inFlight = jobs?.[0];
  const openJob = jobError ? "unread" as const : !inFlight ? null : { id: inFlight.id as string, mine: inFlight.created_by === actorId,
    view: await jobView(transitionClient(), inFlight.id as string, actorId).catch((e: Error) => { console.error(`discovery page: the AI request could not be read: ${e.message}`); return null; }) };
  const selections = selError ? null : (sel ?? []).map((x) => ({ id: x.id as string, refType: x.ref_type as string, refId: x.ref_id as string, sha: x.content_sha256 as string }));
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: (await trailNames(projectId)).project },
      { href: `/projects/${projectId}/drafts/${conv.draft_id as string}`, label: draftTitle },
      { href: `/projects/${projectId}/discovery/${conversationId}`, label: discoveryName(conv.intent as string | null, conv.created_at as string) }]}>
      <h1>{draftTitle}</h1>
      <Tabs label="Draft" tabs={draftTabs(projectId, conv.draft_id as string, conversationId)} current={`/projects/${projectId}/discovery/${conversationId}`}
        upFront={arrange("draft", ["member"], { ai: aiState.available }).upFront} />
      <p data-purpose>Write this draft through questions and proposals{conv.intent ? `; this discovery: ${conv.intent as string}` : ""}. <Link href={`/projects/${projectId}/drafts/${conv.draft_id as string}?tab=discover`}>Start another discovery</Link></p>
      <PagePerson key={actorId} id={actorId}><Discovery conversationId={conversationId} draftId={conv.draft_id as string} draftVersion={version} aiState={aiState} missing={missing} pausedReason={settings?.ai_paused ? (settings.paused_reason as string | null) : null} selections={selections} proposals={proposals} openJob={openJob} /></PagePerson>
    </Shell>
  );
}
