"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import type { Override } from "@/ui/Shell";
type Finding = { id: string; code: string; status: string };
// Assess a criterion, raise a finding, resolve or reopen one (T-GUI04-02). Each action names the exact submission digest it was made against.
// Gate 2 (T-GUI04-03) and, for a current GOD holder, recording an override on this exact version that Gate 2 may cite (T-GOD-02b, REQ-J05-04):
// C-11 stands in for the own-contribution review, C-12 for evidence sufficiency; one override is named per verdict; never silent.
export function ReviewActions({ submissionId, submissionSha, criteria, findings, isApprover, canAccept, needsReview, blockers, projectId, isGod, overrideRules, reviewRequired, overrides }: {
  submissionId: string; submissionSha: string; criteria: string[]; findings: Finding[]; isApprover: boolean; canAccept: boolean; needsReview: boolean; blockers: string[];
  projectId: string; isGod: boolean; overrideRules: string[]; reviewRequired: boolean; overrides: Override[] }) {
  const router = useRouter();
  const [criterion, setCriterion] = useState(criteria[0] ?? ""); const [verdict, setVerdict] = useState("satisfied"); const [rationale, setRationale] = useState("");
  const [severity, setSeverity] = useState("blocking"); const [fCriterion, setFCriterion] = useState(""); const [fText, setFText] = useState("");
  const [finding, setFinding] = useState(findings[0]?.id ?? ""); const [rText, setRText] = useState(""); const [msg, setMsg] = useState("");
  const run = async (p: Promise<{ ok: boolean; status: number; data: any }>, ok: string, reset: () => void) => {
    const r = await p; setMsg(r.ok ? ok : `Refused (${r.status}): ${r.data?.error} ${r.data?.message ?? ""}`); if (r.ok) { reset(); router.refresh(); }
  };
  const current = findings.find((f) => f.id === finding); const [examined, setExamined] = useState("");
  const [rule, setRule] = useState("C-12"); const [oRationale, setORationale] = useState("");
  const last = (rule: string) => overrides.filter((o) => o.rule_id === rule).at(-1) ?? null;
  const reviewOverride = reviewRequired ? last("C-11") : null; const evidenceOverride = blockers.length ? last("C-12") : null;
  // the one override this verdict would name; acceptance is possible only if it covers every unmet condition
  const cite = reviewRequired ? reviewOverride : evidenceOverride;
  const acceptable = (!reviewRequired || reviewOverride !== null) && (blockers.length === 0 || (evidenceOverride !== null && !reviewRequired));
  return (
    <div style={{ borderTop: "1px solid #e5e7eb", marginTop: ".75rem", paddingTop: ".5rem" }}>
      <p><strong>Assess</strong>{" "}
        <select value={criterion} onChange={(e) => setCriterion(e.target.value)}>{criteria.map((c) => <option key={c}>{c}</option>)}</select>{" "}
        <select value={verdict} onChange={(e) => setVerdict(e.target.value)}><option value="satisfied">satisfied</option><option value="not_satisfied">not satisfied</option></select>{" "}
        <input value={rationale} onChange={(e) => setRationale(e.target.value)} placeholder="rationale against the evidence" style={{ width: "40%" }} />{" "}
        <button disabled={!rationale.trim()} onClick={() => void run(api(`/api/v1/submissions/${submissionId}/assessments`, { submissionSha256: submissionSha, criterionId: criterion, verdict, rationale, requestId: rid() }), "Assessment recorded.", () => setRationale(""))}>Record</button></p>
      <p><strong>Finding</strong>{" "}
        <select value={severity} onChange={(e) => setSeverity(e.target.value)}><option value="blocking">blocking</option><option value="non_blocking">non-blocking</option></select>{" "}
        <select value={fCriterion} onChange={(e) => setFCriterion(e.target.value)}><option value="">(no criterion)</option>{criteria.map((c) => <option key={c}>{c}</option>)}</select>{" "}
        <input value={fText} onChange={(e) => setFText(e.target.value)} placeholder="what is wrong and what would resolve it" style={{ width: "40%" }} />{" "}
        <button disabled={!fText.trim()} onClick={() => void run(api(`/api/v1/submissions/${submissionId}/findings`, { submissionSha256: submissionSha, severity, criterionId: fCriterion || null, text: fText, requestId: rid() }), "Finding raised.", () => setFText(""))}>Raise</button></p>
      {findings.length > 0 && (
        <p><strong>Resolve / reopen</strong>{" "}
          <select value={finding} onChange={(e) => setFinding(e.target.value)}>{findings.map((f) => <option key={f.id} value={f.id}>{f.code} ({f.status})</option>)}</select>{" "}
          <input value={rText} onChange={(e) => setRText(e.target.value)} placeholder="rationale" style={{ width: "35%" }} />{" "}
          <button disabled={!rText.trim() || !current} onClick={() => void run(api(`/api/v1/findings/${finding}/resolutions`, { status: current?.status === "open" ? "resolved" : "reopened", rationale: rText, requestId: rid() }), "Recorded.", () => setRText(""))}>
            {current?.status === "open" ? "Resolve" : "Reopen"}</button></p>
      )}
      {needsReview && (
        <p><strong>Review (you are not the approver)</strong>{" "}
          <input value={examined} onChange={(e) => setExamined(e.target.value)} placeholder="what you examined in this exact version" style={{ width: "50%" }} />{" "}
          <button disabled={!examined.trim()} onClick={() => void run(api(`/api/v1/submissions/${submissionId}/reviews`, { submissionSha256: submissionSha, examined, requestId: rid() }), "Review recorded.", () => setExamined(""))}>Record review</button></p>
      )}
      {isGod && (
        <p><strong>GOD override</strong> <small>(you are a current holder; process rules only; recorded and displayed, never silent)</small>{" "}
          <select value={rule} onChange={(e) => setRule(e.target.value)}>{overrideRules.map((r) => <option key={r} value={r}>{r}</option>)}</select>{" "}
          <input value={oRationale} onChange={(e) => setORationale(e.target.value)} placeholder="rationale (required)" style={{ width: "35%" }} />{" "}
          <button disabled={!oRationale.trim()} onClick={() => void run(api(`/api/v1/submissions/${submissionId}/overrides`, { projectId, rule, subjectSha256: submissionSha, rationale: oRationale, requestId: rid() }),
            `Override of ${rule} recorded on version ${submissionSha.slice(0, 12)}….`, () => setORationale(""))}>Record on exact version {submissionSha.slice(0, 12)}…</button><br />
          <small>At Gate 2, C-11 stands in for the own-contribution review and C-12 for evidence sufficiency. Never for actor, digest, a superseded revision, a newer version or attribution.</small></p>
      )}
      {isApprover && canAccept && (
        <p><strong>Gate 2</strong>{" "}
          {reviewOverride && <span>You contributed; no review by another member — a recorded GOD override of C-11 by {reviewOverride.actor_email} stands in for it. </span>}
          {evidenceOverride && !reviewRequired && <span>{blockers.length} blocker(s) — a recorded GOD override of C-12 by {evidenceOverride.actor_email} stands in for evidence sufficiency. </span>}
          <button disabled={!acceptable} title={acceptable ? "" : "Resolve the acceptance blockers (or the review) first"}
            onClick={() => void run(api(`/api/v1/submissions/${submissionId}/accept`, { submissionSha256: submissionSha, requestId: rid(), overrideId: cite?.id ?? null }),
              cite ? `Accepted at Gate 2 — ${cite.rule_id} overridden by GOD ${cite.actor_email}.` : "Accepted at Gate 2.", () => undefined)}>
            {cite ? `Accept this exact version citing override of ${cite.rule_id}` : "Accept this exact version"}</button>{" "}
          <small>{!acceptable ? (reviewRequired && blockers.length ? "Needs the review (or a C-11 override) and no blockers; one override is named per verdict." : blockers.length ? `${blockers.length} blocker(s) — see above` : "Needs another member's review (C-11).")
            : "Your explicit decision; nothing accepts automatically."}</small></p>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
