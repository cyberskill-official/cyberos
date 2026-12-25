import { arrange } from "@/ui/roles";
import Link from "next/link";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { loadView, trailNames, frameData, viewerRoles } from "@/ui/load";
import { Gate, OverrideBadge, OverrideList, Panel, Shell, sha, type Override } from "@/ui/Shell";
import { ExternalWork, LessonForm, ProgressReport } from "./PackageActions";
import { Tabs } from "@/ui/Tabs";
import { StageLine, StageUnavailable } from "@/ui/StageLine";
import { loadPackageStage } from "@/ui/stage";
import { RevisionForm } from "./RevisionForm";
import { HandoffPanel, type HandoffRow } from "./HandoffPanel";
import { when } from "@/ui/ItemList";
import { revisionStatusText } from "@/ui/revisionStatus";
import { Provenance, loadProvenances } from "@/ui/Provenance";
import { TeamLabel, type TeamLabelView } from "@/ui/TeamLabel";
import { offScreen } from "@/ui/ModuleOff";
import { verdictText } from "@/ui/verdict";
export const dynamic = "force-dynamic";
type View = { package: { id: string; project_id: string; title: string; current_approved_revision: string | null }; is_approver: boolean; authorization: string;
  authorization_history: Array<{ state: string; reason: string | null; by: string; at: string }>;
  revisions: Array<{ id: string; rev: number; status: string; predecessor_id: string | null; content_sha256: string; created_at: string; out_of_date: boolean; override_count: number; decision_override: Override | null; team_label: TeamLabelView | null }>;
  verdicts: Array<{ id: string; gate: number; verdict: string; decided_at: string; subject: string; team_label: TeamLabelView | null }>;   // 0127
  overrides: Override[]; override_count: number;
  progress: Array<{ id: string; task_ref: string | null; status: string; note: string | null; by: string; at: string }>;
  exports: Array<{ id: string; kind: string; manifest_sha256: string; at: string }>; lessons: Array<{ id: string; text: string; status: string }> };
export default async function PackagePage({ params, searchParams }: { params: Promise<{ projectId: string; packageId: string }>; searchParams?: Promise<{ fromDraft?: string | string[]; tab?: string | string[]; revise?: string | string[] }> }) {
  const moduleOff = await offScreen("/projects/[projectId]/packages/[packageId]"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const { projectId, packageId } = await params;
  const sp = (await searchParams) ?? {}; const fromDraft = typeof sp.fromDraft === "string" ? sp.fromDraft : null;   // arrival from "Make a package from this draft"
  // arrival from a draft revision's "Write a new revision" (its content misses what readiness needs): the form opens, and creating
  // the revision is the one primary act there (F-UX-01 review M1)
  const tab = sp.tab === "work" || sp.tab === "deliveries" || sp.tab === "history" ? sp.tab : "plan";
  const revise = sp.revise === "1" && tab === "plan";   // the form is on the Plan tab (review round 2 L-a)
  const l = await loadView<View>("package_view", { p_package: packageId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const v = l.data; const base = `/projects/${projectId}/packages/${packageId}`;
  const dl = await loadView<Array<{ id: string; title: string; latest_version: number | null; latest_blockers: string[] | null; created_at: string }>>("package_deliveries", { p_package: packageId });
  const deliveries = "data" in dl ? dl.data : [];
  const ho = await loadView<HandoffRow[]>("package_handoffs", { p_package: packageId });
  const src = v.package.current_approved_revision ? await loadView<{ revision: { content: { tasks?: Array<{ id: string; title?: string }> } } }>("handoff_source", { p_revision: v.package.current_approved_revision }) : null;
  // shortcut: one revision_view read for each revision, for the predecessor pre-fill; upgrade when packages have many revisions (one read of the contents only)
  const contents = await Promise.all(v.revisions.map((r) => loadView<{ content: unknown }>("revision_view", { p_revision: r.id })));
  const pv = await loadView<{ drafts: Array<{ draft_id: string; title: string }> }>("project_view", { p_project: projectId });
  // REQ-SRC-07 (5): a progress report loaded from the records shows where it came from (0101 gives package_view the row ids)
  // one read for the progress reports (pr427-provenance-rest; review 1b M-5), not one read for each
  const progressProvs = await loadProvenances(projectId, v.progress.map((p) => ["progress_reports", p.id] as const));
  const progressProv = v.progress.map((p) => progressProvs.get(p.id) ?? null);
  const handoffTasks = src && "data" in src ? (src.data.revision.content.tasks ?? []).filter((x) => typeof x?.id === "string") : [];
  const names = await trailNames(projectId);
  // the stage and next step (REQ-UI-03 (5)), from stageOf() as on every screen that shows it; its link is the primary action for
  // the person who takes it (REQ-UI-04: create a revision, open the revision to decide, submit a delivery, open the delivery)
  const st = await loadPackageStage(packageId);
  const viewer = st ? { member: true, approver: st.isApprover, evidenceReviewer: st.isEvidenceReviewer, submitter: st.submitter } : null;
  // on the Work tab, Resume is the approver's one primary act while external work is paused, in every stage (AC-66)
  const resumeIsNext = v.is_approver && v.authorization === "paused";
  const tabHref = (k: string) => (k === "plan" ? base : `${base}?tab=${k}`);
  const TABS: Array<[string, string]> = [["plan", "Plan"], ["work", "Work"], ["deliveries", "Deliveries"], ["history", "History"]];
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: names.project }, { href: base, label: v.package.title }]}>
      <h1>{v.package.title}</h1>
      <p data-purpose>One package from its plan to its accepted delivery.</p>
      {st && viewer ? <StageLine stage={st.stage} label={st.label} projectId={projectId} packageId={packageId} viewer={viewer} primary={!revise && !(resumeIsNext && tab === "work")} /> : <StageUnavailable />}
      <div className="app-spaced">Current approved revision: {sha(v.package.current_approved_revision)} · <Term offered={OWN_MODULE_SCREEN}>External work</Term>: <strong>{v.authorization === "active" ? "allowed" : v.authorization}</strong>{v.authorization === "paused" ? " — handoffs are stopped; drafting continues" : ""}</div>
      <Tabs label="Package" tabs={TABS.map(([k, label]) => ({ label, href: tabHref(k) }))} current={tabHref(tab)} upFront={arrange("package", (await viewerRoles(projectId)).roles).upFront} />
      {/* the four tabs (plan §16) are all rendered on the server, the others hidden: what the screen offered before stays in its markup */}
      <div data-tab-panel role="region" aria-label="Plan tab" hidden={tab !== "plan"}>
        <Panel title="Revisions">
          <p>Each revision is fixed: every edit is a new revision.</p>
          {/* an empty list says what to do next, or that nothing is recorded (REQ-UI-05 (5); ux01-evidence-nb NB-3) */}
          {v.revisions.length === 0 ? <p>No revision yet. Write the first one below.</p> : <table><thead><tr><th>rev</th><th>status</th><th>fingerprint</th><th>predecessor</th><th>rule overrides</th></tr></thead><tbody>
            {v.revisions.map((r) => <tr key={r.id}><td><Link href={`${base}/revisions/${r.id}`}>#{r.rev}</Link></td><td>{revisionStatusText(r.status)}{r.id === v.package.current_approved_revision ? " (current)" : ""}{r.out_of_date ? " (out of date: superseded scope)" : ""} <OverrideBadge decision="approved" o={r.decision_override} /><TeamLabel view={r.team_label} /></td><td>{sha(r.content_sha256)}</td><td>{sha(r.predecessor_id)}</td><td>{r.override_count}</td></tr>)}
          </tbody></table>}
        </Panel>
        {/* a failed optional read is said, never shown as an empty list (REC-AUDIT-005 ui-server-1#4) */}
        {!("data" in pv) && <p>The project&apos;s drafts are unavailable right now.</p>}
        <details className="app-reveal" open={revise || !!fromDraft || v.revisions.length === 0}><summary>Write a new revision</summary>
          <RevisionForm projectId={projectId} packageId={packageId} currentApproved={v.package.current_approved_revision} drafts={"data" in pv ? pv.data.drafts : []} fillFrom={fromDraft} primary={revise}
            revisions={v.revisions.map((r, i) => { const c = contents[i]; return { id: r.id, rev: r.rev, status: r.status, content: "data" in c ? c.data.content : null }; })} />
        </details>
      </div>
      <div data-tab-panel role="region" aria-label="Work tab" hidden={tab !== "work"}>
        {/* the panel stays: its export works without the list (spec section 13: manual work stays available) */}
        {!("data" in ho) && <p>The handoffs are unavailable right now; you can still export a new one.</p>}
        <HandoffPanel revisionId={v.package.current_approved_revision} tasks={handoffTasks} handoffs={"data" in ho ? ho.data : []} authorization={v.authorization} />
        <Panel title="Progress">
          <p>Members report progress here; it is never accepted here.</p>
          <ProgressReport packageId={packageId} currentApproved={v.package.current_approved_revision} />
          {v.progress.length === 0 ? <p>No progress report yet. Add one above.</p> : <ul>{v.progress.map((p, i) => <li key={p.id}>{p.task_ref ?? "—"}: <strong>{p.status}</strong> {p.note ?? ""} <small>({when(p.at)})</small><Provenance p={progressProv[i]} /></li>)}</ul>}
        </Panel>
        {v.is_approver && <ExternalWork packageId={packageId} authorization={v.authorization} primary={!revise && resumeIsNext && tab === "work"} />}
      </div>
      <div data-tab-panel role="region" aria-label="Deliveries tab" hidden={tab !== "deliveries"}>
        <Panel title="Deliveries">
          <p>A delivery is a submitted result: a record, not acceptance.</p>
          {v.package.current_approved_revision ? <p><Link href={`${base}/deliveries/new`}>Submit a delivery</Link> against the current approved revision.</p> : <p>Deliveries become possible once a revision passes plan approval (Gate 1).</p>}
          {!("data" in dl) ? <p>The deliveries are unavailable right now.</p> : deliveries.length > 0 && <ul>{deliveries.map((d) => <li key={d.id}><Link href={`${base}/deliveries/${d.id}`}>{d.title}</Link> — version {d.latest_version ?? "—"}{d.latest_blockers && d.latest_blockers.length ? ` · ${d.latest_blockers.length} blocker(s)` : " · no submission blockers"}</li>)}</ul>}
        </Panel>
      </div>
      <div data-tab-panel role="region" aria-label="History tab" hidden={tab !== "history"}>
        {/* each verdict with its team-size label (REQ-TEAM-06); a verdict with no label is shown as before */}
        <Panel title="Verdicts">{v.verdicts.length > 0 && <ul>{v.verdicts.map((d) => <li key={d.id}><Term offered={OWN_MODULE_SCREEN}>{d.gate === 1 ? "Plan approval (Gate 1)" : "Delivery acceptance (Gate 2)"}</Term> of {d.subject}: <strong>{verdictText(d.verdict)}</strong> <small>({when(d.decided_at)})</small><TeamLabel view={d.team_label} /></li>)}</ul>}
          {v.verdicts.length === 0 && <p>No verdict is recorded yet.</p>}</Panel>
        <Panel title="External work history">{v.authorization_history.length === 0 ? <p>No pause or resume is recorded.</p> : <ul>{v.authorization_history.map((a, i) => <li key={i}>{a.state === "active" ? "allowed" : a.state} — {a.reason ?? ""} <small>({when(a.at)})</small></li>)}</ul>}</Panel>
        <Panel title="Exports"><p>Each export is identified; external copies cannot be recalled.</p>{v.exports.length === 0 ? <p>Nothing is exported yet. A handoff or a task bundle shows here after its export.</p> : <ul>{v.exports.map((e) => <li key={e.id}>{e.kind} {sha(e.manifest_sha256)} <small>({when(e.at)})</small></li>)}</ul>}</Panel>
        <Panel title="Lessons"><p>A lesson is a proposal for a future revision, never an edit.</p>
          {v.lessons.length === 0 ? <p>No lesson yet. Add one below.</p> : <ul>{v.lessons.map((x) => <li key={x.id}>{x.text} <small>[{x.status}]</small></li>)}</ul>}
          <LessonForm projectId={projectId} packageId={packageId} currentApproved={v.package.current_approved_revision} /></Panel>
        <OverrideList overrides={v.overrides} title="Rule overrides in this package" />
      </div>
    </Shell>
  );
}
