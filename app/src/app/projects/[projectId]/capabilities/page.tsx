import { arrange } from "@/ui/roles";
import Link from "next/link";
import { loadView, frameData, viewerRoles } from "@/ui/load";
import { Tabs, projectTabs } from "@/ui/Tabs";
import { Gate, Panel, Shell, sha } from "@/ui/Shell";
import { ReconcileForm, ReleaseForm } from "./CapabilityActions";
import { TraceView, type Trace } from "@/ui/TraceView";
import { when } from "@/ui/ItemList";
import { offScreen } from "@/ui/ModuleOff";
export const dynamic = "force-dynamic";
type Target = { package_id: string; package_title: string; revision_id: string; rev: number; revision_sha256: string };
type Acc = { submission_id: string; delivery_id: string; delivery_title: string; version: number; package_id: string; package_title: string; revision_id: string; rev: number;
  decided_at: string; content_sha256: string; intent_current: boolean };
type Cap = { capability_id: string; target: Target[]; accepted: Acc[]; state_sha256: string; current_accepted_submission_id: string | null; overlap_open: boolean; overlap_packages: number;
  last_reconciliation: { version: number; rationale: string; by: string; at: string; stale: boolean; accepted_submission_id: string | null } | null;
  deployed: { seq: number; version_label: string; deployed_ref: string; at: string; submissions: string[] } | null;
  accepted_not_deployed: boolean; intent_changed_since_acceptance: boolean; deployed_differs_from_accepted: boolean };
type View = { project: { id: string; name: string }; is_approver: boolean; is_release_authority: boolean; capabilities: Cap[];
  accepted_submissions: Array<{ submission_id: string; delivery_title: string; version: number; package_title: string; decided_at: string; capabilities: string[] }>;
  releases: Array<{ id: string; seq: number; version_label: string; deployed_ref: string; schema_version: string; config_sha256: string; note: string | null; by: string; at: string;
    items: Array<{ submission_id: string; delivery_title: string; version: number }> }> };

// Target vs accepted vs deployed (T-GUI04-04; spec §13; AC-30; C-15): three separate facts per capability, none derived from another.
export default async function CapabilitiesPage({ params }: { params: Promise<{ projectId: string }> }) {
  const moduleOff = await offScreen("/projects/[projectId]/capabilities"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const { projectId } = await params;
  const l = await loadView<View>("capability_view", { p_project: projectId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const v = l.data; const pk = (id: string) => `/projects/${projectId}/packages/${id}`;
  // the trace of each revision behind a capability: its current intent and the revisions its accepted deliveries implement
  // the one primary act (REQ-UI-04; F-UX-02): the approver's reconciliation of the first open overlap; the release, for the
  // organization owner, only while no overlap is open
  const overlapOpen = v.capabilities.some((c) => c.overlap_open);
  const firstOverlap = v.is_approver ? v.capabilities.find((c) => c.overlap_open)?.capability_id ?? null : null;
  const revIds = [...new Set(v.capabilities.flatMap((c) => [...c.target.map((t) => t.revision_id), ...c.accepted.map((a) => a.revision_id)]))];
  const traces = new Map(await Promise.all(revIds.map(async (id) => [id, await loadView<Trace>("trace_revision", { p_revision: id })] as const)));
  const traceNames = new Map(await Promise.all(revIds.map(async (id) => [id, await loadView<Record<string, string>>("trace_label_names", { p_revision: id })] as const)));
  const accLink = (a: Acc) => <Link href={`${pk(a.package_id)}/deliveries/${a.delivery_id}`}>{a.delivery_title} v{a.version}</Link>;
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: v.project.name }, { href: `/projects/${projectId}/capabilities`, label: "Capabilities and releases" }]}>
      <h1>Target, accepted and deployed</h1>
      <Tabs label="Project" tabs={projectTabs(projectId)} current={`/projects/${projectId}/capabilities`}
        upFront={arrange("project", (await viewerRoles(projectId)).roles).upFront} />
      <p data-purpose>Three separate facts. Approving intent at plan approval (Gate 1) accepts nothing; only the project approver's delivery acceptance (Gate 2) of an exact delivery does; a release records what was deployed and
        can include only accepted deliveries. A capability is an id a package revision lists under <code>capabilities</code>.</p>
      {/* one section for all capabilities, each with its own heading in it: a screen has at most five sections (REQ-UI-03 (4)) */}
      <Panel title="Capabilities">
      {v.capabilities.length === 0 && <p>No approved revision names a capability yet. A capability shows here when the plan approval (Gate 1) approves a revision that lists it.</p>}
      {v.capabilities.map((c) => {
        const cur = c.accepted.find((a) => a.submission_id === c.current_accepted_submission_id);
        return (
          <section key={c.capability_id}><h3>{`${c.capability_id}${c.overlap_open ? " — overlap: reconciliation needed" : ""}`}</h3>
            <table><thead><tr><th>Target (current approved intent)</th><th>Accepted at delivery acceptance (Gate 2)</th><th>Deployed (release)</th></tr></thead><tbody><tr>
              <td>{c.target.length === 0 ? <em>no current intent</em> : <ul>{c.target.map((t) =>
                <li key={t.revision_id}><Link href={`${pk(t.package_id)}/revisions/${t.revision_id}`}>{t.package_title} #{t.rev}</Link> {sha(t.revision_sha256)}</li>)}</ul>}</td>
              <td>{cur ? <>{accLink(cur)} <small>({cur.package_title}, accepted {when(cur.decided_at)})</small></>
                : c.accepted.length ? <em>undetermined until the overlap is reconciled</em> : <em>nothing accepted</em>}
                {c.intent_changed_since_acceptance && <div><span className="app-tag">Intent changed since acceptance</span> — the accepted delivery implements an earlier revision.</div>}</td>
              <td>{c.deployed ? <>{c.deployed.version_label} (release #{c.deployed.seq}, {c.deployed.deployed_ref})</> : <em>not deployed</em>}
                {c.accepted_not_deployed && <div><span className="app-tag">Accepted, not deployed</span></div>}
                {c.deployed_differs_from_accepted && <div><span className="app-tag">Deployed differs from accepted</span></div>}</td>
            </tr></tbody></table>
            {c.accepted.length > 1 && <p><small>Latest accepted per package: {c.accepted.map((a, i) => <span key={a.submission_id}>{i ? " · " : ""}{accLink(a)} ({a.package_title})</span>)}</small></p>}
            {c.last_reconciliation && <p><small>Reconciled (v{c.last_reconciliation.version}) by {c.last_reconciliation.by} at {when(c.last_reconciliation.at)}: {c.last_reconciliation.rationale}
              {/* stale and overlap_open are separate facts: a new reconciliation is asked for only while there is an overlap to reconcile (REC-AUDIT-005 db-delivery-2#3) */}
              {!c.last_reconciliation.stale ? "" : c.overlap_open ? " — the state has changed since; reconcile again." : " — the state has changed since; it is no longer an overlap, so there is nothing to reconcile."}</small></p>}
            {c.overlap_open && (v.is_approver
              ? <ReconcileForm projectId={projectId} capabilityId={c.capability_id} stateSha={c.state_sha256} primary={c.capability_id === firstOverlap}
                  candidates={c.accepted.map((a) => ({ id: a.submission_id, label: `${a.delivery_title} v${a.version} (${a.package_title})` }))} />
              : <p><em>{c.overlap_packages} packages change this capability. Awaiting the designated approver's reconciliation.</em></p>)}
            {[...new Map([...c.target, ...c.accepted].map((r) => [r.revision_id, r])).values()].map((r) => {
              const t = traces.get(r.revision_id);
              return t && "data" in t && <details key={r.revision_id} open><summary>Trace of {r.package_title} #{r.rev}</summary><TraceView trace={t.data} projectId={projectId} names={(() => { const n = traceNames.get(r.revision_id); return n && "data" in n ? n.data : {}; })()} /></details>;
            })}
          </section>);
      })}
      </Panel>
      <Panel title="Releases">
        <p>{v.releases.length} recorded by the organization owner; a release is never changed.</p>
        {v.releases.length === 0 ? <p>None recorded.</p> : <ul>{v.releases.map((r) => <li key={r.id}>#{r.seq} <strong>{r.version_label}</strong> — {r.deployed_ref}, schema {r.schema_version},
          config {sha(r.config_sha256)} — by {r.by} at {when(r.at)}{r.items.length ? `: ${r.items.map((i) => `${i.delivery_title} v${i.version}`).join("; ")}` : " (no accepted capability change)"}
          {r.note ? <small> — {r.note}</small> : null}</li>)}</ul>}
        {v.is_release_authority && <ReleaseForm projectId={projectId} primary={!overlapOpen} accepted={v.accepted_submissions.map((a) => ({ id: a.submission_id,
          label: `${a.delivery_title} v${a.version} (${a.package_title}; ${a.capabilities.join(", ") || "no capability"})` }))} />}
      </Panel>
    </Shell>
  );
}
