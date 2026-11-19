import Link from "next/link";
import { loadView, frameData } from "@/ui/load";
import { Gate, OverrideBadge, OverrideList, Panel, Shell, sha, type Override } from "@/ui/Shell";
import { ProjectActions } from "./ProjectActions";
import { ProjectAdminPanel } from "@/app/admin/AdminActions";
import { AdapterSettings, type AdaptersView } from "./AdapterSettings";
import { ADAPTER_VERSIONS } from "@/adapters";
import { ProfileSettings, type ProfileRow } from "./ProfileSettings";
export const dynamic = "force-dynamic";
type View = { project: { id: string; name: string }; is_approver: boolean; approver_id: string; members: Array<{ user_id: string; email: string }>;
  drafts: Array<{ draft_id: string; title: string; current_version: number; updated_at: string }>; conversations: Array<{ id: string; draft_id: string; intent: string; status: string }>;
  packages: Array<{ id: string; title: string; current_approved_revision: string | null; authorization: string; revisions: number; override_count: number; decision_override: Override | null }>;
  override_count: number; overrides: Override[]; is_god: boolean };
export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const l = await loadView<View>("project_view", { p_project: projectId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const v = l.data;
  const ad = await loadView<Omit<AdaptersView, "shipped">>("project_adapters", { p_project: projectId });
  // The approver's administration of this project (members, AI pause; REC-AUDIT-004 F-053): read only when the actor is the approver.
  type Admin = { members: Array<{ user_id: string; email: string; is_approver: boolean }>; candidates: Array<{ user_id: string; email: string }>; ai: { paused: boolean; reason: string | null; updated_by: string | null } };
  const adm = v.is_approver ? await loadView<Admin>("project_admin_view", { p_project: projectId }) : null;
  const pf = await loadView<{ is_approver: boolean; profiles: ProfileRow[] }>("project_profiles_view", { p_project: projectId });   // AI profiles (0100)
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: v.project.name }]}>
      <h1>{v.project.name}</h1>
      <p>Approver: {v.members.find((m) => m.user_id === v.approver_id)?.email ?? v.approver_id}{v.is_approver ? " (you)" : ""} · Members: {v.members.map((m) => m.email).join(", ")} · Rule overrides recorded: <strong>{v.override_count}</strong>{v.is_god ? " · you may record rule overrides" : ""}</p>
      <Panel title="Discovery drafts">
        <ul>{v.drafts.map((d) => <li key={d.draft_id}><Link href={`/projects/${projectId}/drafts/${d.draft_id}`}>{d.title || "Untitled"}</Link> — v{d.current_version}
          {v.conversations.filter((c) => c.draft_id === d.draft_id).map((c) => <span key={c.id}> · <Link href={`/projects/${projectId}/discovery/${c.id}`}>discovery{c.intent ? `: ${c.intent}` : ""}</Link></span>)}</li>)}</ul>
        <ProjectActions projectId={projectId} drafts={v.drafts.map((d) => ({ id: d.draft_id, title: d.title }))} />
      </Panel>
      {"data" in pf && <ProfileSettings projectId={projectId} profiles={pf.data.profiles} isApprover={pf.data.is_approver} />}
      {adm && "data" in adm && <Panel title="Members and AI assistance (approver)"><ProjectAdminPanel projectId={projectId} {...adm.data} /></Panel>}
      <p><Link href={`/projects/${projectId}/coverage`}>Coverage inventory</Link> · <Link href={`/projects/${projectId}/capabilities`}>Target, accepted and deployed</Link></p>
      <Panel title="Packages">
        <ul>{v.packages.map((p) => <li key={p.id}><Link href={`/projects/${projectId}/packages/${p.id}`}>{p.title}</Link> — {p.revisions} revision(s), approved: {sha(p.current_approved_revision)} <OverrideBadge decision="approved" o={p.decision_override} />, authorization: <strong>{p.authorization}</strong>{p.override_count ? <>, rule overrides: {p.override_count}</> : null}</li>)}</ul>
      </Panel>
      <OverrideList overrides={v.overrides} title="Rule overrides in this project" />
      {"data" in ad && <AdapterSettings projectId={projectId} view={{ ...ad.data, shipped: Object.values(ADAPTER_VERSIONS).flatMap((vs) => Object.values(vs ?? {}).map((x) => x.describe())) }} />}
    </Shell>
  );
}
