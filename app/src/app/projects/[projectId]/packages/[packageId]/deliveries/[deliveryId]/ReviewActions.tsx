"use client";
import { useState } from "react";
import { api, rid, type ApiResult } from "@/ui/api";
import { useAction, type ActionCall } from "@/ui/announce";
import type { Override } from "@/ui/Shell";
import { gate2Refusal, overlap, proofBlockers, selectedDraft, splitBlockers, unacknowledged, type Gate2Refusal, type ScopeRun } from "@/ui/outcomes";
import { StaleDecision } from "@/ui/StaleDecision";
import { EvidenceLink } from "@/ui/EvidenceLink";
import { Plain, findingLabel, ruleName } from "@/ui/refusal";
import { gateRules } from "@/domain/god";
type Finding = { id: string; code: string; status: string };
/** Per-version generated-scope context from delivery_view (AC-42, migrations 0026 and 0079). */
export type GeneratedScopeContext = { coverage_version: string; generated_units: string[]; contracts: Array<{ id: string; name: string; version: number; contract_sha256: string }>;
  runs: ScopeRun[] };
// Assess a criterion (the evidence reviewer only, REQ-ACC-07), raise a finding (any member), resolve or reopen one (the approver or
// the raiser; the page passes only the findings the caller may resolve) (T-GUI04-02, T-EVID01-05). Each action names the exact submission digest it was made against.
// Gate 2 (T-GUI04-03) and, for a current GOD holder, recording an override on this exact version that Gate 2 may cite (T-GOD-02b, REQ-J05-04):
// C-11 stands in for the own-contribution review, C-12 for evidence sufficiency; one override is named per verdict; never silent.
export function ReviewActions({ deliveryId, submissionId, submissionSha, outputRef, criteria, attachments, findings, assessmentRefusal, isApprover, canAccept, needsReview, blockers, scopeBlockers, projectId, isGod, overrideRules, reviewRequired, overrides, generatedScope, attributed }: {
  deliveryId: string; submissionId: string; submissionSha: string; outputRef: string; criteria: string[]; attachments: Array<{ criterion_id: string; object_sha256: string | null }>; findings: Finding[]; assessmentRefusal: string | null; isApprover: boolean; canAccept: boolean; needsReview: boolean; blockers: string[]; scopeBlockers: string[];
  projectId: string; isGod: boolean; overrideRules: string[]; reviewRequired: boolean; overrides: Override[]; generatedScope: GeneratedScopeContext;
  /** a contributor is declared on this version: attribution, which no override stands in for (C-32; gate2_accept checks it first) */
  attributed: boolean }) {
  const [criterion, setCriterion] = useState(criteria[0] ?? ""); const [verdict, setVerdict] = useState("satisfied"); const [rationale, setRationale] = useState("");
  const [severity, setSeverity] = useState("blocking"); const [fCriterion, setFCriterion] = useState(""); const [fText, setFText] = useState("");
  // the finding acted on is the one shown: the pick while it is listed, else the first listed (a refresh can change the list)
  const [picked, setFinding] = useState(findings[0]?.id ?? ""); const finding = selectedDraft(picked, findings); const [rText, setRText] = useState("");
  const act = useAction({ lead: "Not recorded: " }); const { busy, s } = act;   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  // every action of the area closes the stale and already-decided notices first (ui-client-1#4)
  const run = (c: ActionCall, ok: string, reset: () => void) => { setRefused(null); return act.run(c, ok, { onOk: reset }); };
  // Gate 2 refusals like Gate 1 (spec section 13 row 3; REC-AUDIT-004 F-057): 412 shows the cited and the current subject with a
  // reload, 409 shows the existing decision; nothing is substituted or retried.
  const [refused, setRefused] = useState<Gate2Refusal | null>(null);
  // the refusal's way out (REC-AUDIT-005 ui-client-1#4): the notice closes and the page is read again, so a current view no longer says it is out of date
  const reload = () => { s.begin(); setRefused(null); s.say("Showing the current subject.", { refresh: true }); };
  const accept = (p: () => Promise<ApiResult>, ok: string) => act.guard(async () => {
    s.begin(); setRefused(null);
    const r = await p();
    if (r?.ok) { s.say(ok, { refresh: true }); return; }
    const cur = r?.status === 412 ? await api(`/api/v1/deliveries/${deliveryId}`).catch(() => null) : null;
    const o = gate2Refusal(r, submissionSha, cur?.ok ? cur.data?.latest_content_sha256 ?? null : null);
    if (o.kind === "message") s.fail(o.message); else { setRefused(o); s.fail(o.kind === "stale" ? "Not accepted: your view is out of date (see below)." : "Not accepted: already decided (see below)."); }
  });
  const current = findings.find((f) => f.id === finding); const [examined, setExamined] = useState("");
  const [rule, setRule] = useState("C-12"); const [oRationale, setORationale] = useState(""); const [gateRationale, setGateRationale] = useState("");
  // Gate 2 states generated scope (AC-42): the changed units, checked against the inventory version shown; when one is generated
  // scope, the generation contract and the regeneration run attached. The database decides; this only prepares the statement.
  const [changed, setChanged] = useState(""); const [contractId, setContractId] = useState(generatedScope.contracts[0]?.id ?? "");
  // an acceptance cites only a run this version names (DEC-133, 0079)
  const named = generatedScope.runs.filter((r) => r.named);
  const [runId, setRunId] = useState(named[0]?.id ?? "");
  // DEC-136: runs of this output Gate 2 does not count that worked out of scope never block, but the approver acknowledges each
  const toAcknowledge = generatedScope.runs.filter((r) => r.to_acknowledge);
  const [acked, setAcked] = useState<string[]>([]);
  const pendingAck = unacknowledged(generatedScope.runs, acked);
  const changedUnits = changed.split("\n").map((u) => u.trim()).filter(Boolean);
  const inScope = changedUnits.filter((u) => generatedScope.generated_units.some((g) => overlap(u, g)));
  // what the proof would refuse for the attached contract and run, shown before the decision; the C-12 override is the only stand-in
  const gsBlockers = inScope.length === 0 ? [] : proofBlockers({ changed: inScope, contract: generatedScope.contracts.find((k) => k.id === contractId) ?? null,
    run: named.find((r) => r.id === runId) ?? null, outputRef });
  const gsUnproved = gsBlockers.length > 0;
  const last = (rule: string) => overrides.filter((o) => o.rule_id === rule).at(-1) ?? null;
  // out-of-scope work (AC-29) is refused whatever override is cited (C-32; migration 0076): C-12 stands in for the rest only
  const { scope, evidence } = splitBlockers(blockers, scopeBlockers);
  const reviewOverride = reviewRequired ? last("C-11") : null; const evidenceOverride = evidence.length || gsUnproved ? last("C-12") : null;
  // the one override this verdict would name; acceptance is possible only if it covers every unmet condition
  const cite = reviewRequired ? reviewOverride : evidenceOverride;
  const acceptable = changedUnits.length > 0 && scope.length === 0 && pendingAck.length === 0 && attributed && (!reviewRequired || reviewOverride !== null) && ((evidence.length === 0 && !gsUnproved) || (evidenceOverride !== null && !reviewRequired)) && gateRationale.trim() !== "";
  // what the button waits for, in the order of the terms above (REC-AUDIT-005 db-delivery-1#7): a review is named only when one is required
  const toState = [changedUnits.length === 0 && "the changed units", !gateRationale.trim() && "the rationale"].filter(Boolean).join(" and ");
  const oneOverride = "Needs the review by another member (or an override of it) and no blockers; one override is named per verdict.";
  const hint = acceptable ? "Your explicit decision; nothing accepts automatically."
    : !attributed ? "No contributor is declared, so this version cannot be accepted."
    : scope.length > 0 ? "Out-of-scope work blocks acceptance."
    : pendingAck.length > 0 && changedUnits.length > 0 ? `Acknowledge ${pendingAck.length} uncounted out-of-scope run(s) first.`
    // missing units or rationale before the review (the audit's break-check for Gate 2 acceptance, review round 1)
    : toState ? `State ${toState}.`
    : reviewRequired && reviewOverride === null ? (evidence.length || gsUnproved ? oneOverride : "Needs another member's review.")
    : reviewRequired ? oneOverride
    : evidence.length ? `${evidence.length} blocker(s) — see above` : "The generated-scope proof would be refused — see above.";
  return (
    <div className="app-divided">
      {assessmentRefusal ? <div><strong>Assess</strong> — <small><Plain text={assessmentRefusal} /></small></div> : (
      <p><strong>Assess</strong>{" "}
        <select aria-label="Criterion to assess" value={criterion} onChange={(e) => setCriterion(e.target.value)}>{criteria.map((c) => <option key={c}>{c}</option>)}</select>{" "}
        <select aria-label="Verdict" value={verdict} onChange={(e) => setVerdict(e.target.value)}><option value="satisfied">satisfied</option><option value="not_satisfied">not satisfied</option></select>{" "}
        <input aria-label="Assessment rationale" value={rationale} onChange={(e) => setRationale(e.target.value)} placeholder="rationale against the evidence" className="app-w-md" />{" "}
        <button disabled={busy || !rationale.trim()} onClick={() => void run({ url: `/api/v1/submissions/${submissionId}/assessments`, body: { submissionSha256: submissionSha, criterionId: criterion, verdict, rationale } }, "Assessment recorded.", () => setRationale(""))}>Record</button></p>)}
      {/* the attachments beside each criterion, for the evidence reviewer while assessing (AC-52) */}
      {!assessmentRefusal && <ul>{criteria.map((c) => { const atts = attachments.filter((e) => e.criterion_id === c && e.object_sha256);
        return <li key={c}>{c}: {atts.length === 0 ? <em>no attachment</em> : atts.map((e) => <EvidenceLink key={e.object_sha256} projectId={projectId} sha={e.object_sha256!} criterion={c} />)}</li>; })}</ul>}
      <p><strong>Finding</strong>{" "}
        <select aria-label="Finding severity" value={severity} onChange={(e) => setSeverity(e.target.value)}><option value="blocking">blocking</option><option value="non_blocking">non-blocking</option></select>{" "}
        <select aria-label="Finding criterion" value={fCriterion} onChange={(e) => setFCriterion(e.target.value)}><option value="">(no criterion)</option>{criteria.map((c) => <option key={c}>{c}</option>)}</select>{" "}
        <input aria-label="Finding" value={fText} onChange={(e) => setFText(e.target.value)} placeholder="what is wrong and what would resolve it" className="app-w-md" />{" "}
        <button disabled={busy || !fText.trim()} onClick={() => void run({ url: `/api/v1/submissions/${submissionId}/findings`, body: { submissionSha256: submissionSha, severity, criterionId: fCriterion || null, text: fText } }, "Finding raised.", () => setFText(""))}>Raise</button></p>
      {findings.length > 0 && (
        <p><strong>Resolve / reopen</strong>{" "}
          <select aria-label="Finding to resolve or reopen" value={finding} onChange={(e) => setFinding(e.target.value)}>{findings.map((f) => <option key={f.id} value={f.id}>{findingLabel(f.code)} ({f.status})</option>)}</select>{" "}
          <input aria-label="Resolution rationale" value={rText} onChange={(e) => setRText(e.target.value)} placeholder="rationale" className="app-w-sm" />{" "}
          <button disabled={busy || !rText.trim() || !current} onClick={() => void run({ url: `/api/v1/findings/${finding}/resolutions`, body: { status: current?.status === "open" ? "resolved" : "reopened", rationale: rText } }, "Recorded.", () => setRText(""))}>
            {current?.status === "open" ? "Resolve" : "Reopen"}</button></p>
      )}
      {needsReview && (
        <p><strong>Review (you are not the approver)</strong>{" "}
          <input aria-label="What you examined" value={examined} onChange={(e) => setExamined(e.target.value)} placeholder="what you examined in this exact version" className="app-w-md" />{" "}
          <button disabled={busy || !examined.trim()} onClick={() => void run({ url: `/api/v1/submissions/${submissionId}/reviews`, body: { submissionSha256: submissionSha, examined } }, "Review recorded.", () => setExamined(""))}>Record review</button></p>
      )}
      {isGod && (
        <div><strong>Rule override</strong> <small>(you may record overrides; process rules only; recorded and displayed, never silent)</small>{" "}
          <select aria-label="Rule to override" value={rule} onChange={(e) => setRule(e.target.value)}>{overrideRules.filter((r) => gateRules("delivery").includes(r)).map((r) => <option key={r} value={r}>{ruleName(r)}</option>)}</select>{" "}
          <input aria-label="Override rationale" value={oRationale} onChange={(e) => setORationale(e.target.value)} placeholder="rationale (required)" className="app-w-sm" />{" "}
          <button disabled={busy || !oRationale.trim()} onClick={() => void run({ url: `/api/v1/submissions/${submissionId}/overrides`, body: { projectId, rule, subjectSha256: submissionSha, rationale: oRationale } },
            `Override of ${ruleName(rule)} recorded on version ${submissionSha.slice(0, 12)}….`, () => setORationale(""))}>Record on exact version {submissionSha.slice(0, 12)}…</button><br />
          <small>At Gate 2 an override stands in for the review by another member or for evidence sufficiency. Never for actor, digest, a superseded revision, a newer version, attribution or out-of-scope work.</small>
          <details><summary>Rules</summary><small>Review by another member C-11, evidence sufficiency C-12; out-of-scope work AC-29; the override right is the GOD role (C-32).</small></details></div>
      )}
      {isApprover && canAccept && (
        <div><strong>Gate 2</strong>{" "}
          {reviewOverride && <span>You contributed; no review by another member — a recorded override of that review by {reviewOverride.actor_email} stands in for it. </span>}
          {scope.length > 0 && <span>Out-of-scope work: {scope.length} run task(s) outside the approved revision; no override stands in for it. </span>}
          {!attributed && <span>No accountable contributor is declared on this version; no override stands in for attribution. </span>}
          {evidenceOverride && !reviewRequired && attributed && <span>{evidence.length} blocker(s) — a recorded override of evidence sufficiency by {evidenceOverride.actor_email} stands in for it. </span>}
          <br /><label>Units this version changes (one path or component per line; checked against coverage inventory {generatedScope.coverage_version.slice(0, 12)}…)<br />
            <textarea value={changed} onChange={(e) => setChanged(e.target.value)} rows={3} className="app-w-md" /></label><br />
          {changedUnits.length === 0 ? <small>State the changed units — a decision silent on generated scope cannot be recorded.</small>
            : inScope.length === 0 ? <small>Generated scope: <strong>not applicable</strong> (no changed unit is generated scope in this inventory version).</small>
            : <span><small>Generated scope <strong>applies</strong>: {inScope.join(", ")}. Attach</small>{" "}
                <select aria-label="Generation manifest" value={contractId} onChange={(e) => setContractId(e.target.value)}><option value="">(no generation manifest)</option>
                  {generatedScope.contracts.map((k) => <option key={k.id} value={k.id}>{k.name} v{k.version}</option>)}</select>{" "}
                <select aria-label="Regeneration run" value={runId} onChange={(e) => setRunId(e.target.value)}><option value="">(no regeneration run)</option>
                  {named.map((r) => <option key={r.id} value={r.id}>run {r.id.slice(0, 8)} → {r.output_commit}{r.assessment ? ` (${r.assessment.verdict})` : " (unassessed)"}</option>)}</select>
                {gsBlockers.length > 0 && <><br /><small>The proof would be refused: {gsBlockers.join("; ")}.{evidenceOverride ? "" : " Only a recorded override of evidence sufficiency stands in for it."}</small></>}</span>}<br />
          {toAcknowledge.length > 0 && <><small>Runs of this output that Gate 2 does not count (neither named nor recorded by the submitter or a declared human)
            worked on tasks outside the approved revision. They do not block, but you acknowledge each before accepting; this is not an override and does not count them:</small>
            {toAcknowledge.map((r) => <span key={r.id}><br /><label><input type="checkbox" checked={acked.includes(r.id)}
              onChange={(e) => setAcked((cur) => (e.target.checked ? [...cur, r.id] : cur.filter((x) => x !== r.id)))} />{" "}
              run {r.id.slice(0, 8)} recorded by {r.recorded_by}: {r.out_of_scope_tasks.join(", ")}</label></span>)}<br /></>}
          <label>Rationale (one line){" "}<input aria-label="Gate 2 rationale (one line)" value={gateRationale} onChange={(e) => setGateRationale(e.target.value.replace(/[\r\n]+/g, " "))} maxLength={500} className="app-w-md" /></label><br />
          <button disabled={busy || !acceptable} title={acceptable ? "" : "State the rationale and the changed units, and resolve the acceptance blockers (or the review) first"}
            onClick={() => void accept(() => api(`/api/v1/submissions/${submissionId}/accept`, { submissionSha256: submissionSha, requestId: rid(), overrideId: cite?.id ?? null, rationale: gateRationale,
              generatedScope: { applies: inScope.length > 0, changedUnits, coverageVersion: generatedScope.coverage_version,
                contractId: inScope.length > 0 ? contractId || null : null, runManifestId: inScope.length > 0 ? runId || null : null,
                acknowledgedRuns: toAcknowledge.map((r) => r.id).filter((id) => acked.includes(id)) } }),
              cite ? `Accepted at Gate 2 — ${ruleName(cite.rule_id)} overridden by ${cite.actor_email}.` : "Accepted at Gate 2.")}>
            {cite ? `Accept this exact version citing the override of ${ruleName(cite.rule_id)}` : "Accept this exact version"}</button>{" "}
          <small>{hint}</small></div>
      )}
      {refused?.kind === "stale" && <StaleDecision message={refused.message} cited={refused.cited} current={refused.current} onReload={reload} />}
      {refused?.kind === "decided" && <div><strong>{refused.message}</strong></div>}
      {act.region}
    </div>
  );
}
