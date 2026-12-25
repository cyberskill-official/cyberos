"use client";
import { useState, type ReactNode } from "react";
import { useAction } from "@/ui/announce";
import { EvidenceLink } from "@/ui/EvidenceLink";
import { ENDED_TEXT_KEPT, Plain } from "@/ui/refusal";
import { resultWords } from "@/handoff/result";
import { PRIMARY } from "@/ui/primary";
import { ASSESSMENT_VERDICTS, assessmentText } from "@/ui/verdict";
// One table per version: each criterion with its claim, its attachment, its assessment and the assess control in its row (T-UX01-07;
// plan §16 "Delivery"; REQ-UI-04). The assess control is the evidence reviewer's (REQ-ACC-07): the same request as before, naming
// the exact submission digest; for anyone else the row says why they do not assess (assessment_refusal). The first criterion to assess,
// or to assess again, carries the screen's primary action when the evidence reviewer's next step is an assessment.
type Evidence = { id: string; criterion_id: string; result: string; result_schema?: number | null; summary: string; check_ref: string | null; object_sha256: string | null };
type Assessment = { id: string; criterion_id: string; version: number; verdict: string; rationale: string; assessor: string; versions: number };

/** The assess control, with the criterion's attachments beside it for the evidence reviewer while assessing (AC-52). */
function AssessControl({ projectId, submissionId, submissionSha, criterion, attachments, primary }: { projectId: string; submissionId: string; submissionSha: string; criterion: string;
  attachments: string[]; primary: boolean }) {
  const [verdict, setVerdict] = useState("satisfied"); const [rationale, setRationale] = useState("");
  const { run, busy, region } = useAction({ lead: "Not recorded: ", ended: ENDED_TEXT_KEPT });
  // one stack of fields in the narrow Assess column; the rationale field fills the column, so its placeholder is not cut (N2 shots)
  return (
    <div className="app-fields">
      <select aria-label={`Verdict on ${criterion}`} value={verdict} onChange={(e) => setVerdict(e.target.value)}>{ASSESSMENT_VERDICTS.map((v) => <option key={v} value={v}>{assessmentText(v)}</option>)}</select>{" "}
      <input aria-label={`Rationale for ${criterion}`} value={rationale} onChange={(e) => setRationale(e.target.value)} placeholder="rationale against the evidence" className="app-w-full" />{" "}
      <button {...(primary ? PRIMARY : {})} disabled={busy || !rationale.trim()}
        onClick={() => void run({ url: `/api/v1/submissions/${submissionId}/assessments`, key: "assessment", body: { submissionSha256: submissionSha, criterionId: criterion, verdict, rationale } }, "Assessment recorded.", { onOk: () => setRationale("") })}>Record the assessment of {criterion}</button>
      {attachments.length > 0 && <div><small>{attachments.length === 1 ? "Attachment: " : "Attachments: "}</small>{attachments.map((sha) => <EvidenceLink key={sha} projectId={projectId} sha={sha} criterion={criterion} />)}</div>}
      {region}
    </div>
  );
}

export function CriterionTable({ projectId, submissionId, submissionSha, criteria, evidence, assessments, assessmentRefusal, primaryCriterion, provenance }: {
  projectId: string; submissionId: string; submissionSha: string; criteria: string[]; evidence: Evidence[]; assessments: Assessment[];
  assessmentRefusal: string | null; primaryCriterion: string | null;
  /** Where each evidence item and assessment came from (REQ-SRC-07 (5)), rendered by the page and placed in its row. */
  provenance: Record<string, ReactNode>;
}) {
  const rows = [...new Set([...criteria, ...evidence.map((e) => e.criterion_id)])];
  return (
    <>
      <table><thead><tr><th>Criterion</th><th>Claim</th><th>Attachment</th><th>Assessment</th>{!assessmentRefusal ? <th>Assess</th> : null}</tr></thead><tbody>
        {rows.map((c) => { const ev = evidence.filter((e) => e.criterion_id === c); const a = assessments.find((x) => x.criterion_id === c);
          return <tr key={c}><td>{c}</td>
            <td>{ev.length === 0 ? <em>no evidence</em> : ev.map((e) => <div key={e.id}>{resultWords(e.result, e.result_schema)} — {e.summary}{e.check_ref ? <> · check {e.check_ref}</> : null}{provenance[e.id]}</div>)}</td>
            <td>{ev.filter((e) => e.object_sha256).length === 0 ? <em>no attachment</em> : ev.filter((e) => e.object_sha256).map((e) => <EvidenceLink key={e.id} projectId={projectId} sha={e.object_sha256!} criterion={c} />)}</td>
            <td>{a ? <>{assessmentText(a.verdict)} — {a.rationale} <small>({a.assessor}, version {a.version} of {a.versions})</small>{provenance[a.id]}</> : <em>not yet assessed</em>}</td>
            {!assessmentRefusal ? <td>{criteria.includes(c) && <AssessControl projectId={projectId} submissionId={submissionId} submissionSha={submissionSha} criterion={c} primary={c === primaryCriterion}
              attachments={ev.map((e) => e.object_sha256).filter((x): x is string => !!x)} />}</td> : null}</tr>; })}
      </tbody></table>
      <p><small>Every earlier assessment of a criterion is kept; the latest is shown.</small></p>
      {assessmentRefusal ? <p><small>Assessing this version: <Plain text={assessmentRefusal} /></small></p> : null}
    </>
  );
}
