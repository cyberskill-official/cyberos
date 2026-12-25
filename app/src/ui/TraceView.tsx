import { sha } from "@/ui/Shell";
import { EvidenceLink } from "@/ui/EvidenceLink";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import type { TeamLabel as Label } from "@/domain/team";
import { TeamLabel } from "@/ui/TeamLabel";
import { resultWords } from "@/handoff/result";
import { assessmentText, reviewCounts, verdictText } from "@/ui/verdict";
// Trace view (T-PILOT01-08, REQ-TRC-01, AC-54): renders trace_revision, the trace AC-29 checks, as one row per criterion and
// submitted version, so the page cannot disagree with the trace. Nothing here is computed; every cell is a trace field,
// and an evidence result is that field in words (resultWords).
type Crit = { criterion_id: string; check: string | null; tasks: string[];
  evidence: Array<{ result: string; result_schema?: number | null; summary: string | null; check_ref: string | null; object_sha256: string | null }>;
  assessment: { verdict: string; version: number; at: string } | null };
/** An independent review the trace carries (0127, REQ-TEAM-06): its report listed by SHA-256, marked missing. `counts` (0256): the gate counts it. */
type IR = { id: string; reviewer_kind: string; identity: string; subject_sha256: string; report: { sha256: string; present: boolean }; counts?: boolean };
type Sub = { id: string; version: number; is_latest: boolean; stale: boolean; accepted: boolean; criteria: Crit[];
  decision: { id?: string; verdict: string; decided_at: string; team_label?: Label | null } | null; independent_reviews?: IR[] };
export type Trace = { criteria: Array<{ id: string; check: string | null }>; tasks: Array<{ id: string; criteria?: string[] }>;
  deliveries: Array<{ id: string; title: string; submissions: Sub[] | null }>;
  team_size_verdicts?: { one: number; two: number }; independent_reviews?: IR[];
  decisions?: Array<{ id: string; gate: number; verdict: string; decided_at: string; team_label?: Label | null }> };

/** `names`: user id to name for the people the labels list (trace_label_names, 0139); the trace itself carries ids, as its export does. */
export function TraceView({ trace, projectId, names = {} }: { trace: Trace; projectId: string; names?: Record<string, string> }) {
  const subs = trace.deliveries.flatMap((d) => (d.submissions ?? []).map((s) => ({ d, s })));
  const tasksOf = (id: string) => trace.tasks.filter((t) => Array.isArray(t.criteria) && t.criteria.includes(id)).map((t) => t.id);
  // the labels and independent reviews (REQ-TEAM-06): the label names the people by name, as everywhere else (review EV1-01)
  const irs = [...(trace.independent_reviews ?? []), ...subs.flatMap(({ s }) => s.independent_reviews ?? [])];
  const label = (l: Label | null | undefined, gate: number) => l ? <TeamLabel view={{ label: l, gate, reviewer: irs.find((x) => x.id === l.independent_review_id)?.identity ?? null, names }} /> : null;
  const tc = trace.team_size_verdicts;
  return <>{tc && <p data-team-size-verdicts>One-person verdicts: {tc.one}; two-person verdicts: {tc.two}.</p>}
    {(trace.decisions ?? []).filter((d) => d.gate === 1).map((d) => <p key={d.id}><Term offered={OWN_MODULE_SCREEN}>Plan approval (Gate 1)</Term>: {verdictText(d.verdict)}{label(d.team_label, 1)}</p>)}
    {irs.length > 0 && <ul>{irs.map((x) => <li key={x.id} data-independent-review={x.id}>Independent review by {x.identity} ({x.reviewer_kind}) of {sha(x.subject_sha256, "subject fingerprint")}: report {sha(x.report.sha256, "report fingerprint")}{x.report.present ? "" : " (listed, not included)"}{x.counts === undefined ? "" : ` — ${reviewCounts(x.counts)}`}</li>)}</ul>}
    <table><thead><tr><th>Criterion</th><th>Check</th><th>Tasks</th><th>Delivery</th><th>Evidence</th><th>Assessment</th><th>Verdict at delivery acceptance (Gate 2)</th></tr></thead><tbody>
    {subs.length === 0 && trace.criteria.map((c) => <tr key={c.id} data-criterion={c.id}><td>{c.id}</td><td>{c.check || <strong>missing</strong>}</td>
      <td>{tasksOf(c.id).join(", ") || <em>none</em>}</td><td colSpan={4}><em>no delivery yet</em></td></tr>)}
    {subs.flatMap(({ d, s }) => s.criteria.map((c) => <tr key={`${s.id}-${c.criterion_id}`} data-criterion={c.criterion_id} data-submission={s.id}>
      <td>{c.criterion_id}</td><td>{c.check || <strong>missing</strong>}</td><td>{c.tasks.join(", ") || <em>none</em>}</td>
      <td>{d.title} v{s.version}{s.is_latest ? "" : " (superseded)"}{s.stale ? " — stale" : ""}</td>
      <td>{c.evidence.length === 0 ? <em>none</em> : <ul>{c.evidence.map((e, i) => <li key={i}>{resultWords(e.result, e.result_schema)}: {e.summary}{e.check_ref ? ` (${e.check_ref})` : ""}
        {e.object_sha256 && <> <EvidenceLink projectId={projectId} sha={e.object_sha256} criterion={c.criterion_id} /></>}</li>)}</ul>}</td>
      <td>{c.assessment ? `${assessmentText(c.assessment.verdict)} (v${c.assessment.version})` : <em>not assessed</em>}</td>
      <td>{s.decision ? <>{verdictText(s.decision.verdict)}{label(s.decision.team_label, 2)}</> : <em>no decision</em>}</td>
    </tr>))}
  </tbody></table></>;
}
