import Link from "next/link";
import { loadView, trailNames, frameData } from "@/ui/load";
import { Gate, OverrideBadge, OverrideList, Panel, Shell, sha, type Override } from "@/ui/Shell";
import { ReviewActions, type GeneratedScopeContext } from "./ReviewActions";
import { ProofActions, type NamedRun } from "./ProofActions";
import { EvidenceLink } from "@/ui/EvidenceLink";
import type { GeneratedScope } from "@/domain/deliveries";
import type { EvidenceReviewer } from "@/domain/membership";
import { noNamedRun, runStanding } from "@/ui/outcomes";
import { Plain, findingLabel } from "@/ui/refusal";
import { when } from "@/ui/ItemList";
import { Provenance, loadProvenance } from "@/ui/Provenance";
export const dynamic = "force-dynamic";
type Sub = { id: string; version: number; revision_id: string; revision_rev: number; revision_sha256: string; is_current_revision: boolean; output_ref: string; output_sha256: string | null;
  tool_label: string | null; note: string | null; submitter: string; content_sha256: string; at: string;
  declarations: Array<{ email: string; role: string; agent_label: string | null }>;
  evidence: Array<{ id: string; criterion_id: string; result: string; summary: string; check_ref: string | null; object_sha256: string | null }>; blockers: string[];
  criteria: string[]; acceptance_blockers: string[]; scope_blockers: string[]; runs: string[]; named_runs: NamedRun[]; approver_contributed: boolean; review_present: boolean; is_latest: boolean;
  reviews: Array<{ reviewer: string; examined: string; at: string }>;
  decision: { id: string; verdict: string; actor: string; decided_at: string; subject_sha256: string; override: Override | null; generated_scope: GeneratedScope | null; rationale: string | null } | null;
  generated_scope: GeneratedScopeContext;
  overrides: Override[]; override_count: number;
  assessments: Array<{ id: string; criterion_id: string; version: number; verdict: string; rationale: string; assessor: string; at: string; versions: number }>;
  assessment_refusal: string | null;
  findings: Array<{ id: string; code: string; severity: string; criterion_id: string | null; text: string; raised_by: string; at: string; status: string; can_resolve: boolean;
    history: Array<{ version: number; status: string; rationale: string; by: string; at: string }> }> };
type View = { delivery: { id: string; project_id: string; title: string; created_at: string }; package: { id: string; title: string }; is_approver: boolean; can_add_version: boolean;
  evidence_reviewer: EvidenceReviewer; is_evidence_reviewer: boolean;
  is_god: boolean; override_rules: string[]; submissions: Sub[] };
// Generated scope (AC-42, T-EVID01-01): the condition Gate 2 checks, shown before the decision (inventory version, generated units,
// the revision's generation contracts, the regeneration runs for this exact output and their independent assessment) and, once
// decided, the statement the decision recorded — proof, not applicable (with the inventory version) or overridden by GOD.
function GeneratedScopeInfo({ gs, decided, outputRef }: { gs: GeneratedScopeContext; decided: GeneratedScope | null; outputRef: string }) {
  return (
    <div>
      <p><strong>Generated scope</strong> — coverage inventory version {sha(gs.coverage_version)}; generated units: {gs.generated_units.length === 0 ? <em>none</em> : gs.generated_units.map((u) => <code key={u}>{u} </code>)}</p>
      {decided ? <div>Decision recorded generated scope as <strong>{decided.condition === "not_applicable" ? "not applicable" : decided.condition === "proof" ? "applicable — proved" : "applicable — evidence sufficiency overridden"}</strong>{" "}
          against inventory {sha(decided.coverage_version)}; changed units: {decided.changed_units.join(", ")}
          {decided.applies && <> · generated: {decided.generated_changes.join(", ")} · manifest {decided.contract_id ?? "—"} · run {decided.run_manifest_id ?? "—"}</>}
          {decided.overridden_conditions.length > 0 && <> · overridden: <Plain text={decided.overridden_conditions.join("; ")} /></>}</div>
        : <p><em>Gate 2 is refused unless the decision states the units this delivery changes against this inventory version. When any of them is generated scope,
          it needs the revision&apos;s generation contract and a regeneration run for the exact output <code>{outputRef}</code> that produced every changed generated unit,
          with all deciding checks passing and assessed by someone who is neither a contributor nor the submitter; otherwise the decision records &quot;not applicable&quot;.</em></p>}
      {/* only a named run can be cited (DEC-133): a run that matches the output only by a short or full id is listed below but cannot be */}
      {!decided && gs.generated_units.length > 0 && noNamedRun(gs.runs) && <p>Blocker if generated scope applies: <strong>no regeneration run this version names is recorded for output {outputRef}</strong>
        {gs.runs.length > 0 && <> (the runs below match it but are not named; Gate 2 cites only a named run, and a new version can name one)</>}.</p>}
      {/* each run of this output: whether this version names it (DEC-133: only a named run is cited), who recorded it and its scope (AC-29) */}
      {gs.runs.length > 0 && <ul>{gs.runs.map((r) => <li key={r.id}>run {r.id.slice(0, 8)} ({r.kind}) for {r.output_commit}, recorded by {r.recorded_by}:{" "}
            {runStanding(r, decided?.run_manifest_id) === "named" ? "named by this version" : runStanding(r, decided?.run_manifest_id) === "cited" ? "cited by the decision"
              : <em>not named by this version (counted only if its submitter or a declared human recorded it before the submission)</em>};{" "}
            {r.to_acknowledge && <><strong>not counted, and the approver acknowledges it before accepting</strong>;{" "}</>}
            {decided?.acknowledged_runs?.includes(r.id) && <><strong>acknowledged by the decision, not counted</strong>;{" "}</>}
            {r.out_of_scope_tasks.length > 0 ? <strong>tasks outside the approved revision: {r.out_of_scope_tasks.join(", ")}</strong> : "tasks within the approved revision"};{" "}
            checks {r.all_checks_passed ? "all passed" : <strong>not all passed</strong>}; produced {r.outputs.join(", ") || "nothing"};{" "}
            {r.assessment ? <>independent assessment <strong>{r.assessment.verdict}</strong> by {r.assessment.assessor}</> : <strong>no independent assessment</strong>}</li>)}</ul>}
    </div>
  );
}

// Delivery history (T-GUI04-01): every submitted version, immutable; blockers shown as they stand now (spec §13 "Out of date").
export default async function DeliveryPage({ params }: { params: Promise<{ projectId: string; packageId: string; deliveryId: string }> }) {
  const { projectId, packageId, deliveryId } = await params;
  const l = await loadView<View>("delivery_view", { p_delivery: deliveryId });
  const prov = await loadProvenance(projectId, "deliveries", deliveryId);
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const v = l.data; const base = `/projects/${projectId}/packages/${packageId}`;
  // REQ-SRC-07 (5): each loaded submission, evidence item and assessment shows where it came from (0101 gives delivery_view the row ids)
  const provs = new Map(await Promise.all(v.submissions.flatMap((s) => [["submissions", s.id], ...s.evidence.map((e) => ["evidence_items", e.id]), ...s.assessments.map((a) => ["assessments", a.id])])
    .map(async ([table, id]) => [id, await loadProvenance(projectId, table, id)] as const)));
  const provOf = (id: string) => provs.get(id) ?? null;
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: (await trailNames(projectId)).project }, { href: base, label: v.package.title }, { href: `${base}/deliveries/${deliveryId}`, label: v.delivery.title }]}>
      <h1>{v.delivery.title}</h1>
      <Provenance p={prov} />
      <p><strong>Who may assess:</strong> {v.evidence_reviewer ? <>the project&apos;s evidence reviewer {v.evidence_reviewer.email}{v.is_evidence_reviewer ? " (you)" : ""}, designated by {v.evidence_reviewer.designated_by} since {when(v.evidence_reviewer.since)} — never a declared contributor, the submitter or the approver.</>
        : <em>no evidence reviewer is designated — nobody can record assessments until S designates one, so Gate 2 stays blocked.</em>} Any member may raise a finding; the approver or the member who raised it resolves it.</p>
      <p>Submitted results are records, not acceptance. Acceptance is the approver's Gate 2 on one exact version. {v.can_add_version ? <Link href={`${base}/deliveries/new?delivery=${v.delivery.id}`}>Submit a new version</Link>
        : <small>Only this delivery&apos;s creator, its submitters and the humans they declared add a version to it; start a new delivery instead.</small>}</p>
      {v.submissions.map((s) => {
        // one derived state per version: Gate 2 can still decide it (the latest version, on the current approved revision, undecided)
        const decidable = s.is_latest && s.is_current_revision && !s.decision;
        return (
        <Panel key={s.id} title={`Version ${s.version} — ${s.output_ref}${s.decision ? " — ACCEPTED (Gate 2)" : ""}${s.is_current_revision ? "" : " — Out of date"}`}>
          {s.decision && <div><strong>Accepted at Gate 2</strong> by {s.decision.actor} on {when(s.decision.decided_at)} — exact content {sha(s.decision.subject_sha256)}.{" "}
            <OverrideBadge decision="accepted" o={s.decision.override} />{s.decision.rationale && <> Rationale: {s.decision.rationale}.</>} A later version inherits nothing from this decision.</div>}
          <p>Implements revision <Link href={`${base}/revisions/${s.revision_id}`}>#{s.revision_rev}</Link> {sha(s.revision_sha256)}{s.is_current_revision ? " (current approved)" : " — superseded; reconcile and resubmit against the current approved revision"} · output {sha(s.output_sha256)} · record {sha(s.content_sha256)}</p>
          <p>Submitted by {s.submitter} on {when(s.at)} · tool: {s.tool_label ?? "—"} (tool and submitter are not attribution)</p>
          <Provenance p={provOf(s.id)} />
          <p><strong>Accountable:</strong> {s.declarations.length === 0 ? <em>none declared</em> : s.declarations.map((d) => `${d.email} (${d.role}${d.agent_label ? `, via ${d.agent_label}` : ""})`).join("; ")}</p>
          <table><thead><tr><th>criterion</th><th>claimed result</th><th>summary</th><th>check</th><th>attachment</th></tr></thead><tbody>
            {s.evidence.map((e, i) => <tr key={i}><td>{e.criterion_id}</td><td>{e.result}</td><td>{e.summary}</td><td>{e.check_ref ?? ""}</td><td>{e.object_sha256 ? <EvidenceLink projectId={v.delivery.project_id} sha={e.object_sha256} criterion={e.criterion_id} /> : "—"}</td></tr>)}
          </tbody></table>
          {s.evidence.filter((e) => provOf(e.id)).map((e) => <div key={e.id}><small>{e.criterion_id} evidence: </small><Provenance p={provOf(e.id)} /></div>)}
          <p><strong>Assessments</strong> (current version per criterion; every earlier version is kept)</p>
          <table><thead><tr><th>criterion</th><th>verdict</th><th>rationale</th><th>by</th><th>version</th></tr></thead><tbody>
            {s.criteria.map((c) => { const a = s.assessments.find((x) => x.criterion_id === c);
              return <tr key={c}><td>{c}</td><td>{a ? a.verdict.replace("_", " ") : <em>not yet assessed</em>}</td><td>{a?.rationale ?? ""}</td><td>{a?.assessor ?? ""}</td><td>{a ? `${a.version} of ${a.versions}` : ""}</td></tr>; })}
          </tbody></table>
          {s.assessments.filter((a) => provOf(a.id)).map((a) => <div key={a.id}><small>{a.criterion_id} assessment: </small><Provenance p={provOf(a.id)} /></div>)}
          {s.findings.length > 0 && <><p><strong>Findings</strong></p><ul>{s.findings.map((f) => (
            <li key={f.id}>{findingLabel(f.code)} [{f.severity.replace("_", "-")}{f.criterion_id ? `, ${f.criterion_id}` : ""}] <strong>{f.status}</strong> — {f.text} <small>(raised by {f.raised_by})</small>
              {f.history.length > 0 && <ul>{f.history.map((h) => <li key={h.version}><small>{h.status} by {h.by}: {h.rationale} ({when(h.at)})</small></li>)}</ul>}</li>))}</ul></>}
          {/* blockers are Gate 2 blockers only on a version Gate 2 can still decide; on an accepted or earlier version they stay listed
              as open issues (tombstoned evidence, open findings), never as "no blockers" (REC-AUDIT-005 db-delivery-1#2, #4) */}
          {decidable ? (s.acceptance_blockers.length > 0 ? <><p><strong>Would block acceptance at Gate 2:</strong></p><ul>{s.acceptance_blockers.map((b, i) => <li key={i}><Plain text={b} /></li>)}</ul></>
            : <p><strong>No acceptance blockers.</strong> Acceptance is still the approver's explicit Gate 2 decision.</p>)
            : s.acceptance_blockers.length > 0 && <><p><strong>Open issues on this version{s.decision ? " (the acceptance stands)" : " (this version cannot be accepted)"}:</strong></p>
              <ul>{s.acceptance_blockers.map((b, i) => <li key={i}><Plain text={b} /></li>)}</ul></>}
          <GeneratedScopeInfo gs={s.generated_scope} decided={s.decision?.generated_scope ?? null} outputRef={s.output_ref} />
          {/* REQ-J05-08 (AC-61): the runs this version names; beside each without a proof by the evidence reviewer, the proof control for that reviewer */}
          {s.named_runs.length > 0 && <><p><strong>Runs this version names</strong></p><ul>{s.named_runs.map((r) => (
            <li key={r.id}>run {r.id.slice(0, 8)} ({r.kind}){r.output_commit ? ` for ${r.output_commit}` : ""}, recorded by {r.recorded_by}:{" "}
              {r.proof ? <>proof <strong>{r.proof.verdict}</strong> by the evidence reviewer {r.proof.assessor} ({when(r.proof.at)})</> : <em>no proof by the evidence reviewer yet</em>}
              {r.can_prove && <ProofActions run={r} generatedUnits={s.generated_scope.generated_units} />}</li>))}</ul></>}
          {/* review_present: the review Gate 2 counts, by someone other than the current approver (C-11; 0109 own_review_present). It
              decides only an undecided version; a decided one lists its reviews, since its reviewer may be appointed approver later */}
          {s.approver_contributed && <p><strong>Own-contribution review (by another member):</strong> {(s.decision ? s.reviews.length === 0 : !s.review_present) ? <em>required — the approver contributed to this delivery
            {s.reviews.length > 0 && " (the review on record is by the current approver, so it does not count)"}</em>
            : s.reviews.map((r) => `${r.reviewer}: ${r.examined}`).join("; ")}</p>}
          {s.overrides.length > 0 && <OverrideList overrides={s.overrides} title={`Rule overrides on version ${s.version}`} />}
          <ReviewActions deliveryId={deliveryId} submissionId={s.id} submissionSha={s.content_sha256} outputRef={s.output_ref} criteria={s.criteria} attachments={s.evidence} findings={s.findings.filter((f) => f.can_resolve).map((f) => ({ id: f.id, code: f.code, status: f.status }))}
            assessmentRefusal={s.assessment_refusal}
            isApprover={v.is_approver} canAccept={v.is_approver && decidable}
            needsReview={s.approver_contributed && !v.is_approver && !s.review_present && !s.decision} blockers={s.acceptance_blockers} scopeBlockers={s.scope_blockers}
            projectId={v.delivery.project_id} isGod={v.is_god && decidable} overrideRules={v.override_rules}
            reviewRequired={s.approver_contributed && !s.review_present} overrides={s.overrides.filter((o) => o.subject_sha256 === s.content_sha256)}
            generatedScope={s.generated_scope} attributed={s.declarations.some((d) => d.role === "contributor")} />
          {s.note && <p><small>Note: {s.note}</small></p>}
        </Panel>);
      })}
    </Shell>
  );
}
