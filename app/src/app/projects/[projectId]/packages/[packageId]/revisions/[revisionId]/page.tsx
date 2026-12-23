import { loadView, trailNames, frameData } from "@/ui/load";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { StageLine } from "@/ui/StageLine";
import { loadPackageStage } from "@/ui/stage";
import { Gate, Panel, Shell, sha } from "@/ui/Shell";
import { RevisionActions, type RevisionView } from "./RevisionActions";
import { ProjectionsPanel, type ProjectionsView } from "./ProjectionsPanel";
import { TraceView, type Trace } from "@/ui/TraceView";
import { Provenance, loadProvenances } from "@/ui/Provenance";
import { offScreen } from "@/ui/ModuleOff";
export const dynamic = "force-dynamic";
type RevisionContent = { policy_version?: string; adr_refs?: string[]; spec_set?: unknown; criteria?: Array<{ id: string; text: string; check?: string }>; plan?: unknown; tasks?: unknown; open_inputs?: unknown[] };
export default async function RevisionPage({ params }: { params: Promise<{ projectId: string; packageId: string; revisionId: string }> }) {
  const moduleOff = await offScreen("/projects/[projectId]/packages/[packageId]/revisions/[revisionId]"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const { projectId, packageId, revisionId } = await params;
  const l = await loadView<RevisionView>("revision_view", { p_revision: revisionId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const v = l.data; const c = v.content as RevisionContent;
  const pj = await loadView<ProjectionsView>("revision_projections", { p_revision: revisionId });
  const tr = await loadView<Trace>("trace_revision", { p_revision: revisionId });
  const trNames = await loadView<Record<string, string>>("trace_label_names", { p_revision: revisionId });
  // one read for the page (pr427-provenance-rest; 0226). It covers the revision, its decisions, its reviews and its declared
  // contributions. It also covers the resolutions of the findings: 0227 gives their ids.
  const resolutions = v.reviews.flatMap((r) => r.items.flatMap((f) => (f.resolution ? [{ id: f.resolution.id, seq: f.seq, who: r.reviewer_email }] : [])));
  const provs = await loadProvenances(projectId, [["package_revisions", revisionId] as const, ...v.decisions.map((d) => ["decisions", d.id] as const),
    ...v.reviews.map((r) => ["reviews", r.id] as const), ...resolutions.map((x) => ["review_finding_resolutions", x.id] as const),
    ...v.contributions.map((c) => ["contributions", c.id] as const)]);
  const prov = provs.get(revisionId) ?? null;
  const decisionProv = v.decisions.map((d) => ({ id: d.id, gate: d.gate, p: provs.get(d.id) ?? null })).filter((x) => x.p);
  const reviewProv = v.reviews.map((r) => ({ id: r.id, who: r.reviewer_email, p: provs.get(r.id) ?? null })).filter((x) => x.p);
  const resolutionProv = resolutions.map((x) => ({ ...x, p: provs.get(x.id) ?? null })).filter((x) => x.p);
  const declarationProv = v.contributions.map((c) => ({ id: c.id, who: c.email, kind: c.kind, p: provs.get(c.id) ?? null })).filter((x) => x.p);
  const names = await trailNames(projectId, packageId);
  const st = await loadPackageStage(packageId);   // the package's stage, the same statement as on the package screen (REQ-UI-03 (5))
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: names.project }, { href: `/projects/${projectId}/packages/${packageId}`, label: names.pkg },
      { href: `/projects/${projectId}/packages/${packageId}/revisions/${revisionId}`, label: `Revision #${v.revision.rev}` }]}>
      <h1>Revision #{v.revision.rev} — <span className="app-upper">{v.revision.status}</span></h1>
      {(v.revision.id === v.current_approved_revision || v.revision.out_of_date) && <p><strong>{v.revision.id === v.current_approved_revision ? "The current approved revision." : ""}{v.revision.out_of_date ? " Out of date (superseded scope: its predecessor is no longer the current approved revision)." : ""}</strong></p>}
      <p data-purpose>One exact revision of the plan, read and approved at <Term offered={OWN_MODULE_SCREEN}>Plan approval (Gate 1)</Term>.</p>
      <details className="app-inline-block"><summary>Subject fingerprint</summary><code>{v.revision.content_sha256}</code></details>
      <div className="app-spaced">Predecessor: {sha(v.revision.predecessor_id)} · Policy: {c.policy_version || <em>missing</em>} · ADRs: {(c.adr_refs ?? []).join(", ") || <em>none</em>}</div>
      <Provenance p={prov} />
      {decisionProv.map((x) => <div key={x.id}><small>{x.gate === 1 ? "Plan approval (Gate 1)" : "Delivery acceptance (Gate 2)"} decision: </small><Provenance p={x.p} /></div>)}
      {reviewProv.map((x) => <div key={x.id}><small>Review by {x.who ?? "a removed account"}: </small><Provenance p={x.p} /></div>)}
      {resolutionProv.map((x) => <div key={x.id}><small>Resolution of finding {x.seq} in the review by {x.who ?? "a removed account"}: </small><Provenance p={x.p} /></div>)}
      {declarationProv.map((x) => <div key={x.id}><small>Declared contribution ({x.kind}) of {x.who}: </small><Provenance p={x.p} /></div>)}
      {st && <StageLine stage={st.stage} label={st.label} projectId={projectId} packageId={packageId} viewer={{ member: true, approver: st.isApprover, evidenceReviewer: st.isEvidenceReviewer, submitter: st.submitter }} />}
      <Panel title="Content">
        <p>This revision is fixed: an edit is a new revision.</p>
        <details open><summary>Specification</summary><pre>{JSON.stringify(c.spec_set, null, 2)}</pre></details>
        <details open><summary>Criteria → deciding checks</summary><table><thead><tr><th>id</th><th>criterion</th><th>check</th></tr></thead><tbody>
          {(c.criteria ?? []).map((x) => <tr key={x.id}><td>{x.id}</td><td>{x.text}</td><td>{x.check || <strong>missing</strong>}</td></tr>)}</tbody></table></details>
        <details><summary>Plan</summary><pre>{JSON.stringify(c.plan, null, 2)}</pre></details>
        <details><summary>Tasks</summary><pre>{JSON.stringify(c.tasks, null, 2)}</pre></details>
        {(c.open_inputs ?? []).length > 0 && <details><summary>Open inputs</summary><pre>{JSON.stringify(c.open_inputs, null, 2)}</pre></details>}
      </Panel>
      <RevisionActions projectId={projectId} packageId={packageId} view={v} actorId={l.actorId}
        trace={"data" in tr ? <TraceView trace={tr.data} projectId={projectId} names={"data" in trNames ? trNames.data : {}} /> : null}
        projections={"data" in pj ? <ProjectionsPanel revisionId={revisionId} status={v.revision.status} view={pj.data} /> : null} />
    </Shell>
  );
}
