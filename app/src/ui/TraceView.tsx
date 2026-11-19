import { EvidenceLink } from "@/ui/EvidenceLink";
// Trace view (T-PILOT01-08, REQ-TRC-01, AC-54): renders trace_revision, the trace AC-29 checks, as one row per criterion and
// submitted version, so the page cannot disagree with the trace. Nothing here is computed; every cell is a trace field.
type Crit = { criterion_id: string; check: string | null; tasks: string[];
  evidence: Array<{ result: string; summary: string | null; check_ref: string | null; object_sha256: string | null }>;
  assessment: { verdict: string; version: number; at: string } | null };
type Sub = { id: string; version: number; is_latest: boolean; stale: boolean; accepted: boolean; criteria: Crit[];
  decision: { verdict: string; decided_at: string } | null };
export type Trace = { criteria: Array<{ id: string; check: string | null }>; tasks: Array<{ id: string; criteria?: string[] }>;
  deliveries: Array<{ id: string; title: string; submissions: Sub[] | null }> };

export function TraceView({ trace, projectId }: { trace: Trace; projectId: string }) {
  const subs = trace.deliveries.flatMap((d) => (d.submissions ?? []).map((s) => ({ d, s })));
  const tasksOf = (id: string) => trace.tasks.filter((t) => Array.isArray(t.criteria) && t.criteria.includes(id)).map((t) => t.id);
  return <table><thead><tr><th>Criterion</th><th>Check</th><th>Tasks</th><th>Delivery</th><th>Evidence</th><th>Assessment</th><th>Verdict at delivery acceptance (Gate 2)</th></tr></thead><tbody>
    {subs.length === 0 && trace.criteria.map((c) => <tr key={c.id} data-criterion={c.id}><td>{c.id}</td><td>{c.check || <strong>missing</strong>}</td>
      <td>{tasksOf(c.id).join(", ") || <em>none</em>}</td><td colSpan={4}><em>no delivery yet</em></td></tr>)}
    {subs.flatMap(({ d, s }) => s.criteria.map((c) => <tr key={`${s.id}-${c.criterion_id}`} data-criterion={c.criterion_id} data-submission={s.id}>
      <td>{c.criterion_id}</td><td>{c.check || <strong>missing</strong>}</td><td>{c.tasks.join(", ") || <em>none</em>}</td>
      <td>{d.title} v{s.version}{s.is_latest ? "" : " (superseded)"}{s.stale ? " — stale" : ""}</td>
      <td>{c.evidence.length === 0 ? <em>none</em> : <ul>{c.evidence.map((e, i) => <li key={i}>{e.result}: {e.summary}{e.check_ref ? ` (${e.check_ref})` : ""}
        {e.object_sha256 && <> <EvidenceLink projectId={projectId} sha={e.object_sha256} criterion={c.criterion_id} /></>}</li>)}</ul>}</td>
      <td>{c.assessment ? `${c.assessment.verdict} (v${c.assessment.version})` : <em>not assessed</em>}</td>
      <td>{s.decision ? <>{s.decision.verdict}{s.accepted ? " — accepted" : ""}</> : <em>no decision</em>}</td>
    </tr>))}
  </tbody></table>;
}
