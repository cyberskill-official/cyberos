import { currentUserId, sessionClient, transitionClient } from "@/db/server";
import { readDraft } from "@/domain/drafts";
import { DraftEditor } from "./DraftEditor";
import { notFound } from "next/navigation";
import Link from "next/link";
import { PagePerson } from "@/ui/announce";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { Tabs, draftTabs } from "@/ui/Tabs";
import { DraftPrimary, MakePackage, StartDiscovery } from "./DraftActions";
import { aiOn, trailNames, frameData } from "@/ui/load";
import { arrange } from "@/ui/roles";
import { DomainError } from "@/domain/errors";
import { offScreen } from "@/ui/ModuleOff";
import { discoveryName } from "@/ui/ItemList";
import { conversationText } from "@/ui/storedWords";

export default async function DraftPage({ params, searchParams }: { params: Promise<{ projectId: string; draftId: string }>; searchParams?: Promise<{ tab?: string | string[] }> }) {
  const moduleOff = await offScreen("/projects/[projectId]/drafts/[draftId]"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const { projectId, draftId } = await params;
  const actorId = await currentUserId();
  if (!actorId) return <Gate state="signed-out" />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  let draft;
  try { draft = await readDraft(transitionClient(), projectId, draftId, actorId); }
  // missing, or the reader is not a member (draft_view): 404 either way (denial-page-status, 1A); a failed read reaches the error
  // boundary, never "not found" (REC-AUDIT-005 ui-server-1#1)
  catch (e) { if (e instanceof DomainError && e.code === "NOT_FOUND") notFound(); throw e; }
  const names = await trailNames(projectId);
  const db = await sessionClient();   // member-scoped read under RLS
  // the draft's discoveries, newest first (the conversations the project screen already lists under each draft)
  const { data: convs, error: convError } = await db.from("conversations").select("id, intent, status, created_at").eq("draft_id", draftId).eq("project_id", projectId).order("created_at", { ascending: false });
  if (convError) console.error("draft page: the discoveries could not be read:", convError.message);
  const conversations = (convs ?? []) as Array<{ id: string; intent: string | null; status: string; created_at: string }>;
  const tabs = draftTabs(projectId, draftId, conversations[0]?.id ?? null);
  const discover = (await searchParams)?.tab === "discover";
  const title = draft.title || "Untitled draft";
  const content = (draft.current?.content as Record<string, unknown>) ?? {};
  const hasContent = draft.current_version > 0 && Object.keys(content).length > 0;
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: names.project }, { href: `/projects/${projectId}/drafts/${draftId}`, label: title }]}>
      <h1>{title}</h1>
      <Tabs label="Draft" tabs={tabs} current={discover ? tabs[1].href : tabs[0].href} upFront={arrange("draft", ["member"], { ai: await aiOn(projectId) }).upFront} />
      <PagePerson key={actorId} id={actorId}>{discover ? <>
        <p data-purpose>Write this draft through questions and proposals: a discovery asks, you answer, and a proposal you accept changes the draft.</p>
        <Panel title="Start a discovery"><StartDiscovery projectId={projectId} draftId={draftId} primary /></Panel>
        <Panel title="Discoveries of this draft">
          {convError ? <p>The discoveries are unavailable right now.</p> : conversations.length === 0 ? <p>None yet. Start one above.</p>
            : <ul>{conversations.map((c) => <li key={c.id}><Link href={`/projects/${projectId}/discovery/${c.id}`}>{discoveryName(c.intent, c.created_at)}</Link> ({conversationText(c.status)})</li>)}</ul>}
        </Panel>
      </> : <>
        <p data-purpose>Write this draft by hand. Once it has content, make a package from it.</p>
        {/* an open save conflict (read here, or met while editing) holds the one primary act in the editor (F-UX-08) */}
        <DraftPrimary initial={!!draft.conflict}>
          <DraftEditor person={actorId} projectId={projectId} draftId={draftId} initialVersion={draft.current_version} primary={!hasContent}
            initialContent={content} initialConflict={draft.conflict} />
          <Panel title="Make a package">
            <p>A package is one piece of work, from its plan to its accepted delivery. Its first revision is filled from this draft for you to review.</p>
            <MakePackage projectId={projectId} draftId={draftId} primary={hasContent} />
          </Panel>
        </DraftPrimary>
      </>}</PagePerson>
    </Shell>
  );
}
