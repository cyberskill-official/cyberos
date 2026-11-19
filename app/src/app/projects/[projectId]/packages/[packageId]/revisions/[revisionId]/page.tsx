import { loadView, trailNames, frameData } from "@/ui/load";
import { Gate, Panel, Shell, sha } from "@/ui/Shell";
import { RevisionActions, type RevisionView } from "./RevisionActions";
import { ProjectionsPanel, type ProjectionsView } from "./ProjectionsPanel";
import { TraceView, type Trace } from "@/ui/TraceView";
import { Provenance, loadProvenance } from "@/ui/Provenance";
export const dynamic = "force-dynamic";
type RevisionContent = { policy_version?: string; adr_refs?: string[]; spec_set?: unknown; criteria?: Array<{ id: string; text: string; check?: string }>; plan?: unknown; tasks?: unknown; open_inputs?: unknown[] };
export default async function RevisionPage({ params }: { params: Promise<{ projectId: string; packageId: string; revisionId: string }> }) {
  const { projectId, packageId, revisionId } = await params;
  const l = await loadView<RevisionView>("revision_view", { p_revision: revisionId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const v = l.data; const c = v.content as RevisionContent;
  const pj = await loadView<ProjectionsView>("revision_projections", { p_revision: revisionId });
  const tr = await loadView<Trace>("trace_revision", { p_revision: revisionId });
  const prov = await loadProvenance(projectId, "package_revisions", revisionId);
  const decisionProv = (await Promise.all(v.decisions.map(async (d) => ({ id: d.id, gate: d.gate, p: await loadProvenance(projectId, "decisions", d.id) })))).filter((x) => x.p);
  const names = await trailNames(projectId, packageId);
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: names.project }, { href: `/projects/${projectId}/packages/${packageId}`, label: names.pkg },
      { href: `/projects/${projectId}/packages/${packageId}/revisions/${revisionId}`, label: `Revision #${v.revision.rev}` }]}>
      <h1>Revision #{v.revision.rev} — <span className="app-upper">{v.revision.status}</span>{v.revision.id === v.current_approved_revision ? " (current approved)" : ""}{v.revision.out_of_date ? " — Out of date (superseded scope: its predecessor is no longer the current approved revision)" : ""}</h1>
      <p>Subject digest: <code>{v.revision.content_sha256}</code><br />Predecessor: {sha(v.revision.predecessor_id)} · Policy: {c.policy_version || <em>missing</em>} · ADRs: {(c.adr_refs ?? []).join(", ") || <em>none</em>}</p>
      <Provenance p={prov} />
      {decisionProv.map((x) => <div key={x.id}><small>Gate {x.gate} decision: </small><Provenance p={x.p} /></div>)}
      <Panel title="Package content (immutable)">
        <details open><summary>Specification</summary><pre>{JSON.stringify(c.spec_set, null, 2)}</pre></details>
        <details open><summary>Criteria → deciding checks</summary><table><thead><tr><th>id</th><th>criterion</th><th>check</th></tr></thead><tbody>
          {(c.criteria ?? []).map((x) => <tr key={x.id}><td>{x.id}</td><td>{x.text}</td><td>{x.check || <strong>missing</strong>}</td></tr>)}</tbody></table></details>
        <details><summary>Plan</summary><pre>{JSON.stringify(c.plan, null, 2)}</pre></details>
        <details><summary>Tasks</summary><pre>{JSON.stringify(c.tasks, null, 2)}</pre></details>
        {(c.open_inputs ?? []).length > 0 && <details><summary>Open inputs</summary><pre>{JSON.stringify(c.open_inputs, null, 2)}</pre></details>}
      </Panel>
      {"data" in tr && <Panel title="Trace"><details open><summary>Each criterion with its tasks, deliveries, evidence, assessments and verdicts</summary><TraceView trace={tr.data} projectId={projectId} /></details></Panel>}
      <RevisionActions projectId={projectId} packageId={packageId} view={v} actorId={l.actorId} />
      {"data" in pj && <ProjectionsPanel revisionId={revisionId} status={v.revision.status} view={pj.data} />}
    </Shell>
  );
}
