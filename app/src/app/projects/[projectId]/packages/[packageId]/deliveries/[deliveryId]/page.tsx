import Link from "next/link";
import { loadView } from "@/ui/load";
import { Gate, Panel, Shell, sha } from "@/ui/Shell";
export const dynamic = "force-dynamic";
type Sub = { id: string; version: number; revision_id: string; revision_rev: number; revision_sha256: string; is_current_revision: boolean; output_ref: string; output_sha256: string | null;
  tool_label: string | null; note: string | null; submitter: string; content_sha256: string; at: string;
  declarations: Array<{ email: string; role: string; agent_label: string | null }>;
  evidence: Array<{ criterion_id: string; result: string; summary: string; check_ref: string | null; object_sha256: string | null }>; blockers: string[] };
type View = { delivery: { id: string; title: string; created_at: string }; package: { id: string; title: string }; is_approver: boolean; submissions: Sub[] };
// Delivery history (T-GUI04-01): every submitted version, immutable; blockers shown as they stand now (spec §13 "Out of date").
export default async function DeliveryPage({ params }: { params: Promise<{ projectId: string; packageId: string; deliveryId: string }> }) {
  const { projectId, packageId, deliveryId } = await params;
  const l = await loadView<View>("delivery_view", { p_delivery: deliveryId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const v = l.data; const base = `/projects/${projectId}/packages/${packageId}`;
  return (
    <Shell crumbs={[{ href: `/projects/${projectId}`, label: "Project" }, { href: base, label: v.package.title }, { label: v.delivery.title }]}>
      <h1>{v.delivery.title}</h1>
      <p>Submitted results are records, not acceptance. Acceptance is the approver's Gate 2 on one exact version. <Link href={`${base}/deliveries/new?delivery=${v.delivery.id}`}>Submit a new version</Link></p>
      {v.submissions.map((s) => (
        <Panel key={s.id} title={`Version ${s.version} — ${s.output_ref}${s.is_current_revision ? "" : " — Out of date"}`}>
          <p>Implements revision <Link href={`${base}/revisions/${s.revision_id}`}>#{s.revision_rev}</Link> {sha(s.revision_sha256)}{s.is_current_revision ? " (current approved)" : " — superseded; reconcile and resubmit against the current approved revision"} · output {sha(s.output_sha256)} · record {sha(s.content_sha256)}</p>
          <p>Submitted by {s.submitter} on {new Date(s.at).toLocaleString()} · tool: {s.tool_label ?? "—"} (tool and submitter are not attribution)</p>
          <p><strong>Accountable:</strong> {s.declarations.length === 0 ? <em>none declared</em> : s.declarations.map((d) => `${d.email} (${d.role}${d.agent_label ? `, via ${d.agent_label}` : ""})`).join("; ")}</p>
          <table><thead><tr><th>criterion</th><th>claimed result</th><th>summary</th><th>check</th><th>attachment</th></tr></thead><tbody>
            {s.evidence.map((e, i) => <tr key={i}><td>{e.criterion_id}</td><td>{e.result}</td><td>{e.summary}</td><td>{e.check_ref ?? ""}</td><td>{sha(e.object_sha256)}</td></tr>)}
          </tbody></table>
          {s.blockers.length > 0 ? <><p><strong>Would block acceptance:</strong></p><ul>{s.blockers.map((b, i) => <li key={i}>{b}</li>)}</ul></> : <p>No blockers from the submission itself; assessment and Gate 2 are separate.</p>}
          {s.note && <p><small>Note: {s.note}</small></p>}
        </Panel>
      ))}
    </Shell>
  );
}
