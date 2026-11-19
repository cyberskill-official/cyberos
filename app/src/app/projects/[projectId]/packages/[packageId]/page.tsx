import Link from "next/link";
import { loadView, trailNames, frameData } from "@/ui/load";
import { Gate, OverrideBadge, OverrideList, Panel, Shell, sha, type Override } from "@/ui/Shell";
import { PackageActions } from "./PackageActions";
import { RevisionForm } from "./RevisionForm";
import { HandoffPanel, type HandoffRow } from "./HandoffPanel";
import { when } from "@/ui/ItemList";
import { Provenance, loadProvenance } from "@/ui/Provenance";
export const dynamic = "force-dynamic";
type View = { package: { id: string; project_id: string; title: string; current_approved_revision: string | null }; is_approver: boolean; authorization: string;
  authorization_history: Array<{ state: string; reason: string | null; by: string; at: string }>;
  revisions: Array<{ id: string; rev: number; status: string; predecessor_id: string | null; content_sha256: string; created_at: string; out_of_date: boolean; override_count: number; decision_override: Override | null }>;
  overrides: Override[]; override_count: number;
  progress: Array<{ id: string; task_ref: string | null; status: string; note: string | null; by: string; at: string }>;
  exports: Array<{ id: string; kind: string; manifest_sha256: string; at: string }>; lessons: Array<{ id: string; text: string; status: string }> };
export default async function PackagePage({ params, searchParams }: { params: Promise<{ projectId: string; packageId: string }>; searchParams?: Promise<{ fromDraft?: string | string[] }> }) {
  const { projectId, packageId } = await params;
  const fd = (await searchParams)?.fromDraft; const fromDraft = typeof fd === "string" ? fd : null;   // arrival from "Make a package from this draft"
  const l = await loadView<View>("package_view", { p_package: packageId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const v = l.data; const base = `/projects/${projectId}/packages/${packageId}`;
  const dl = await loadView<Array<{ id: string; title: string; latest_version: number | null; latest_blockers: string[] | null; created_at: string }>>("package_deliveries", { p_package: packageId });
  const deliveries = "data" in dl ? dl.data : [];
  const ho = await loadView<HandoffRow[]>("package_handoffs", { p_package: packageId });
  const src = v.package.current_approved_revision ? await loadView<{ revision: { content: { tasks?: Array<{ id: string; title?: string }> } } }>("handoff_source", { p_revision: v.package.current_approved_revision }) : null;
  // ponytail: one revision_view read per revision for the predecessor pre-fill; a content-only read when packages grow many revisions.
  const contents = await Promise.all(v.revisions.map((r) => loadView<{ content: unknown }>("revision_view", { p_revision: r.id })));
  const pv = await loadView<{ drafts: Array<{ draft_id: string; title: string }> }>("project_view", { p_project: projectId });
  // REQ-SRC-07 (5): a progress report loaded from the records shows where it came from (0101 gives package_view the row ids)
  const progressProv = await Promise.all(v.progress.map((p) => loadProvenance(projectId, "progress_reports", p.id)));
  const handoffTasks = src && "data" in src ? (src.data.revision.content.tasks ?? []).filter((x) => typeof x?.id === "string") : [];
  const names = await trailNames(projectId);
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: names.project }, { href: base, label: v.package.title }]}>
      <h1>{v.package.title}</h1>
      <p>Current approved revision: {sha(v.package.current_approved_revision)} · Authorization: <strong>{v.authorization}</strong>{v.authorization === "paused" ? " — external work on this package is paused; drafting continues" : ""}</p>
      <Panel title="Revisions (immutable; every edit is a new revision)">
        <table><thead><tr><th>rev</th><th>status</th><th>digest</th><th>predecessor</th><th>rule overrides</th></tr></thead><tbody>
          {v.revisions.map((r) => <tr key={r.id}><td><Link href={`${base}/revisions/${r.id}`}>#{r.rev}</Link></td><td>{r.status}{r.id === v.package.current_approved_revision ? " (current)" : ""}{r.out_of_date ? " (out of date: superseded scope)" : ""} <OverrideBadge decision={r.status} o={r.decision_override} /></td><td>{sha(r.content_sha256)}</td><td>{sha(r.predecessor_id)}</td><td>{r.override_count}</td></tr>)}
        </tbody></table>
      </Panel>
      {/* a failed optional read is said, never shown as an empty list (REC-AUDIT-005 ui-server-1#4) */}
      {!("data" in pv) && <p>The project&apos;s drafts are unavailable right now.</p>}
      <RevisionForm projectId={projectId} packageId={packageId} currentApproved={v.package.current_approved_revision} drafts={"data" in pv ? pv.data.drafts : []} fillFrom={fromDraft}
        revisions={v.revisions.map((r, i) => { const c = contents[i]; return { id: r.id, rev: r.rev, status: r.status, content: "data" in c ? c.data.content : null }; })} />
      <PackageActions projectId={projectId} packageId={packageId} isApprover={v.is_approver} authorization={v.authorization} currentApproved={v.package.current_approved_revision} />
      <Panel title="Deliveries (submitted results — records, not acceptance)">
        {v.package.current_approved_revision ? <p><Link href={`${base}/deliveries/new`}>Submit a delivery</Link> against the current approved revision.</p> : <p>Deliveries become possible once a revision passes Gate 1.</p>}
        {!("data" in dl) ? <p>The deliveries are unavailable right now.</p> : deliveries.length > 0 && <ul>{deliveries.map((d) => <li key={d.id}><Link href={`${base}/deliveries/${d.id}`}>{d.title}</Link> — version {d.latest_version ?? "—"}{d.latest_blockers && d.latest_blockers.length ? ` · ${d.latest_blockers.length} blocker(s)` : " · no submission blockers"}</li>)}</ul>}
      </Panel>
      {/* the panel stays: its export works without the list (spec section 13: manual work stays available) */}
      {!("data" in ho) && <p>The handoffs are unavailable right now; you can still export a new one.</p>}
      <HandoffPanel revisionId={v.package.current_approved_revision} tasks={handoffTasks} handoffs={"data" in ho ? ho.data : []} authorization={v.authorization} />
      <OverrideList overrides={v.overrides} title="Rule overrides in this package" />
      <Panel title="Progress (reported, never accepted here)">
        <ul>{v.progress.map((p, i) => <li key={p.id}>{p.task_ref ?? "—"}: <strong>{p.status}</strong> {p.note ?? ""} <small>({when(p.at)})</small><Provenance p={progressProv[i]} /></li>)}</ul>
      </Panel>
      <Panel title="Authorization history"><ul>{v.authorization_history.map((a, i) => <li key={i}>{a.state} — {a.reason ?? ""} <small>({when(a.at)})</small></li>)}</ul></Panel>
      <Panel title="Exports (identified; external copies cannot be recalled)"><ul>{v.exports.map((e) => <li key={e.id}>{e.kind} {sha(e.manifest_sha256)} <small>({when(e.at)})</small></li>)}</ul></Panel>
      <Panel title="Lessons (proposals for a future revision)"><ul>{v.lessons.map((x) => <li key={x.id}>{x.text} <small>[{x.status}]</small></li>)}</ul></Panel>
    </Shell>
  );
}
