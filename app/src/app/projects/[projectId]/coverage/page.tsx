import { loadView } from "@/ui/load";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { CoverageActions } from "./CoverageActions";
export const dynamic = "force-dynamic";
type Unit = { unit: string; classification: string; rationale: string; provenance: Record<string, unknown>; eligibility: string; versions: number; last_proof: { id: string; kind: string; verdict: string; run_manifest_id: string; at: string } | null };
export default async function CoveragePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const l = await loadView<Unit[]>("coverage_inventory", { p_project: projectId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const groups = ["governing-input", "generated", "transitional", "external-dependency", "excluded"];
  return (
    <Shell crumbs={[{ href: `/projects/${projectId}`, label: "Project" }, { label: "Coverage inventory" }]}>
      <h1>Coverage inventory (Spec-as-Source, staged)</h1>
      <p>What governs, what is demonstrated generated, what is still hand-maintained, what is excluded — with rationale, provenance and the last proof. Limits are shown; history is never deleted.</p>
      {groups.map((g) => (
        <Panel key={g} title={g}>
          {l.data.filter((u) => u.classification === g).length === 0 ? <p><em>none recorded</em></p> :
            <table><thead><tr><th>unit</th><th>eligibility</th><th>rationale</th><th>last proof</th><th>versions</th></tr></thead><tbody>
              {l.data.filter((u) => u.classification === g).map((u) => <tr key={u.unit}><td><code>{u.unit}</code></td><td>{u.eligibility}</td><td>{u.rationale}</td><td>{u.last_proof ? `${u.last_proof.kind}: ${u.last_proof.verdict}` : "—"}</td><td>{u.versions}</td></tr>)}
            </tbody></table>}
        </Panel>))}
      <CoverageActions projectId={projectId} />
    </Shell>
  );
}
