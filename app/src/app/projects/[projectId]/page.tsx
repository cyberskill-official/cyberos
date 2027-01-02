import { Tabs } from "@/ui/Tabs";
import { arrange } from "@/ui/roles";
import Link from "next/link";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { viewerRoles, loadView, frameData } from "@/ui/load";
import { sessionClient } from "@/db/server";
import { discoveryName } from "@/ui/ItemList";
import { PagePerson } from "@/ui/announce";
import { Gate, OverrideBadge, OverrideList, Panel, Shell, sha, type Override } from "@/ui/Shell";
import { StartDraft, StartPackage } from "./ProjectActions";
import { ArchiveExport } from "./ArchiveExport";
import { StageLine } from "@/ui/StageLine";
import { loadPackageStage } from "@/ui/stage";
import { ProjectAdminPanel } from "@/app/admin/AdminActions";
import { AdapterSettings, type AdaptersView } from "./AdapterSettings";
import { ADAPTER_VERSIONS } from "@/adapters";
import { ProfileSettings, type ProfileRow } from "./ProfileSettings";
import { TeamStatement } from "@/ui/TeamStatement";
import type { TeamStatementView } from "@/domain/team";
import { agentMemberText, isAgentMember, type AgentAccountChoice, type ProjectMember } from "@/domain/agents";
import { offScreen } from "@/ui/ModuleOff";
import type { GodProjectEntries } from "@/ops/godRecord";
import { GodEntryList } from "@/app/god/GodEntries";
export const dynamic = "force-dynamic";
type View = { project: { id: string; name: string }; is_approver: boolean; approver_id: string; members: ProjectMember[];
  drafts: Array<{ draft_id: string; title: string; current_version: number; updated_at: string }>; conversations: Array<{ id: string; draft_id: string; intent: string; status: string }>;
  packages: Array<{ id: string; title: string; current_approved_revision: string | null; authorization: string; revisions: number; override_count: number; decision_override: Override | null }>;
  override_count: number; overrides: Override[]; is_god: boolean };
export default async function ProjectPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams?: Promise<{ tab?: string | string[] }> }) {
  const moduleOff = await offScreen("/projects/[projectId]"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const { projectId } = await params;
  const l = await loadView<View>("project_view", { p_project: projectId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const v = l.data; const base = `/projects/${projectId}`;
  const t = (await searchParams)?.tab; const tab = t === "people" || t === "records" ? t : "work";
  // The five tabs (REQ-UI-04): each an address, the current one shown. Work, People and settings and Records are this screen's own:
  // all three are rendered on the server, the others hidden, so what the screen offered before is still in its markup and every
  // stored link and anchor lands on its content (plan §16). Capabilities and releases and Coverage are their own screens.
  const people = `${base}?tab=people`; const records = `${base}?tab=records`;
  const ad = await loadView<Omit<AdaptersView, "shipped">>("project_adapters", { p_project: projectId });
  // The approver's administration of this project (members, AI pause; REC-AUDIT-004 F-053): read only when the actor is the approver.
  type Admin = { members: ProjectMember[]; agent_accounts?: AgentAccountChoice[]; candidates: Array<{ user_id: string; email: string }>; ai: { paused: boolean; reason: string | null; updated_by: string | null } };
  const adm = v.is_approver ? await loadView<Admin>("project_admin_view", { p_project: projectId }) : null;
  const ts = await loadView<TeamStatementView>("project_team_statement", { p_project: projectId });   // the case the current members make (REQ-TEAM-09, 0129)
  const pf = await loadView<{ is_approver: boolean; profiles: ProfileRow[] }>("project_profiles_view", { p_project: projectId });   // AI profiles (0100)
  // the override record's entries in this project, for its members, read for the Records tab only (T-GOD02-06, 0149)
  const ge = tab === "records" ? await loadView<GodProjectEntries>("god_entries_for_project", { p_project: projectId }) : null;
  // each package's stage, read for the Work tab only
  // shortcut: up to four views for each package (loadPackageStage); upgrade when projects have many packages (one read for the project)
  const stages = tab === "work" ? await Promise.all(v.packages.map((p) => loadPackageStage(p.id))) : v.packages.map(() => undefined);
  // project_view gives no start time of a discovery. A discovery with no intent is named by that time (discoveryName), so the times of
  // those discoveries are read here, under RLS, 100 at a time: a request stays short, and no answer reaches the row limit of the Data API. After a failed read such a discovery says that it has no name (L-A review L-3).
  const times = new Map<string, string>();
  const unnamed = v.conversations.filter((c) => !c.intent?.trim()).map((c) => c.id);
  for (let i = 0; i < unnamed.length; i += 100) {
    const { data, error } = await (await sessionClient()).from("conversations").select("id, created_at").in("id", unnamed.slice(i, i + 100));
    if (error) console.error("project page: the times of the discoveries could not be read:", error.message);
    for (const c of (data ?? []) as Array<{ id: string; created_at: string }>) times.set(c.id, c.created_at);
  }
  return (
    <Shell frame={frame} trail={[{ href: base, label: v.project.name }]}>
      <h1>{v.project.name}</h1>
      {/* the tabs the viewer's roles do not use on day one are behind "More" (REQ-DAY-02; T-DAY01-03) */}
      <Tabs label="Project" tabs={[{ label: "Work", href: base }, { label: "Capabilities and releases", href: `/projects/${projectId}/capabilities` },
        { label: "Coverage", href: `/projects/${projectId}/coverage` }, { label: "People and settings", href: people }, { label: "Records", href: records }]} current={tab === "people" ? people : tab === "records" ? records : base}
        upFront={arrange("project", (await viewerRoles(projectId)).roles).upFront} />
      {/* Work: drafts and packages, each package with its stage and next step, "Start a draft" as the primary action */}
      <div data-tab-panel role="region" aria-label="Work" hidden={tab !== "work"}>
        <p data-purpose>The project&apos;s drafts and packages, each with its stage and next step.</p>
        <Panel title="Drafts">
          <PagePerson key={l.actorId} id={l.actorId}><StartDraft projectId={projectId} /></PagePerson>
          {v.drafts.length === 0 ? <p>No draft yet. Start one above.</p> : <ul>{v.drafts.map((d) => <li key={d.draft_id}><Link href={`/projects/${projectId}/drafts/${d.draft_id}`}>{d.title || "Untitled"}</Link> — version {d.current_version}
            {v.conversations.filter((c) => c.draft_id === d.draft_id).map((c) => <span key={c.id}> · <Link href={`/projects/${projectId}/discovery/${c.id}`}>{discoveryName(c.intent, times.get(c.id))}</Link></span>)}</li>)}</ul>}
        </Panel>
        <Panel title="Packages">
          {v.packages.length === 0 ? <p>No package yet. Make one from a draft, on the draft&apos;s screen.</p> : <ul>{v.packages.map((p, i) => { const st = stages[i];
            return <li key={p.id}><Link href={`/projects/${projectId}/packages/${p.id}`}>{p.title}</Link> — {p.revisions} revision(s), approved: {sha(p.current_approved_revision)} <OverrideBadge decision="approved" o={p.decision_override} />,
              external work: <strong>{p.authorization === "active" ? "allowed" : p.authorization}</strong>{p.override_count ? <>, rule overrides: {p.override_count}</> : null}
              {st ? <StageLine stage={st.stage} label={st.label} projectId={projectId} packageId={p.id} viewer={{ member: true, approver: st.isApprover, evidenceReviewer: st.isEvidenceReviewer, submitter: st.submitter }} />
                : st === null ? <p>Its stage is unavailable right now.</p> : null}</li>; })}</ul>}
          <details><summary>Start a package without a draft</summary><StartPackage projectId={projectId} /></details>
        </Panel>
      </div>
      <div data-tab-panel role="region" aria-label="People and settings" hidden={tab !== "people"}>
        <p data-purpose>Who works on this project, and its AI and toolkit settings.</p>
        {"data" in ts ? <TeamStatement view={ts.data} name={v.project.name} projectId={projectId} /> : <p>Who counts on this project is unavailable right now.</p>}
        <p><Term offered={OWN_MODULE_SCREEN}>Project approver</Term>: {v.members.find((m) => m.user_id === v.approver_id)?.email ?? v.approver_id}{v.is_approver ? " (you)" : ""} · Members: {v.members.filter((m) => !isAgentMember(m)).map((m) => m.email).join(", ")}{v.members.some(isAgentMember) && <> · Agent accounts: {v.members.filter(isAgentMember).map(agentMemberText).join(", ")}</>}</p>
        {adm && "data" in adm && <Panel title="Members and AI assistance"><p>The project approver changes these. The organization owner can also add an agent account and remove a member, on the <Term offered={OWN_MODULE_SCREEN}>Organization</Term> screen.</p><ProjectAdminPanel projectId={projectId} name={v.project.name} {...adm.data} /></Panel>}
        {"data" in pf && <ProfileSettings projectId={projectId} profiles={pf.data.profiles} isApprover={pf.data.is_approver} />}
        {"data" in ad && <AdapterSettings projectId={projectId} view={{ ...ad.data, shipped: Object.values(ADAPTER_VERSIONS).flatMap((vs) => Object.values(vs ?? {}).map((x) => x.describe())) }} />}
      </div>
      <div data-tab-panel role="region" aria-label="Records" hidden={tab !== "records"}>
        <p data-purpose>What is recorded for the whole project: its rule overrides and its complete archive.</p>
        <p>Rule overrides recorded: <strong>{v.override_count}</strong>{v.is_god ? " · you may record rule overrides" : ""}</p>
        <OverrideList overrides={v.overrides} title="Rule overrides in this project" />
        {ge && "data" in ge && <GodEntryList entries={ge.data.entries} title="Override record entries" empty="No override act has touched this project." />}
        {v.is_approver && <Panel title="Complete project archive"><ArchiveExport projectId={projectId} /></Panel>}
      </div>
    </Shell>
  );
}
