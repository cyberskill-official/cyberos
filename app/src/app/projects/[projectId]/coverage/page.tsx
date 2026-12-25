import { arrange } from "@/ui/roles";
import { loadView, trailNames, frameData, viewerRoles } from "@/ui/load";
import { Tabs, projectTabs } from "@/ui/Tabs";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { CoverageActions } from "./CoverageActions";
import { offScreen } from "@/ui/ModuleOff";
import { eligibilityText } from "@/ui/storedWords";
export const dynamic = "force-dynamic";
type Unit = { unit: string; classification: string; rationale: string; provenance: Record<string, unknown>; eligibility: string; versions: number; last_proof: { id: string; kind: string; verdict: string; run_manifest_id: string; at: string } | null };
// AC-31 asks for rationale and provenance from the first GUI: the recorded provenance (source digest, contract, run manifest, commit, …)
// is shown as recorded, key by key; an empty record says so instead of hiding it (T-EVID01-03).
const Provenance = ({ p }: { p: Record<string, unknown> | null }) => {
  const entries = Object.entries(p ?? {});
  return entries.length === 0 ? <em>none recorded</em>
    : <ul className="app-list-flush">{entries.map(([k, v]) => <li key={k}>{k}: <code>{typeof v === "string" ? v : JSON.stringify(v)}</code></li>)}</ul>;
};
export default async function CoveragePage({ params }: { params: Promise<{ projectId: string }> }) {
  const moduleOff = await offScreen("/projects/[projectId]/coverage"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const { projectId } = await params;
  const l = await loadView<Unit[]>("coverage_inventory", { p_project: projectId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const pv = await loadView<{ is_approver: boolean }>("project_view", { p_project: projectId });   // whether the viewer is the current approver; if this read fails every classification stays on offer and the server decides
  const groups = ["governing-input", "generated", "transitional", "external-dependency", "excluded"];
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: (await trailNames(projectId)).project }, { href: `/projects/${projectId}/coverage`, label: "Coverage inventory" }]}>
      <h1>Coverage inventory</h1>
      <Tabs label="Project" tabs={projectTabs(projectId)} current={`/projects/${projectId}/coverage`}
        upFront={arrange("project", (await viewerRoles(projectId)).roles).upFront} />
      <p data-purpose>Which parts of the product the specification governs or generates, step by step: what governs, what is demonstrated generated, what is still hand-maintained, what is excluded — with rationale, provenance and the last proof. Limits are shown; history is never deleted.</p>
      <details><summary>Term</summary><small>Spec-as-Source, staged</small></details>
      {groups.map((g) => (
        <Panel key={g} title={g}>
          {l.data.filter((u) => u.classification === g).length === 0 ? <p><em>none recorded</em></p> :
            <table><thead><tr><th>unit</th><th>eligibility</th><th>rationale</th><th>provenance</th><th>last proof</th><th>versions</th></tr></thead><tbody>
              {l.data.filter((u) => u.classification === g).map((u) => <tr key={u.unit}><td><code>{u.unit}</code></td><td>{eligibilityText(u.eligibility)}</td><td>{u.rationale}</td><td><Provenance p={u.provenance} /></td><td>{u.last_proof ? `${u.last_proof.kind}: ${u.last_proof.verdict} (run ${u.last_proof.run_manifest_id.slice(0, 8)})` : "—"}</td><td>{u.versions}</td></tr>)}
            </tbody></table>}
        </Panel>))}
      {/* the five classification groups are this screen's sections; recording a unit is behind its summary (at most five, REQ-UI-03 (4)) */}
      <details className="app-reveal" open><summary>Record or update a unit</summary><CoverageActions projectId={projectId} units={l.data} isApprover={!("data" in pv) || pv.data.is_approver} primary /></details>
    </Shell>
  );
}
