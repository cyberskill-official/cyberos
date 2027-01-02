import { arrange } from "@/ui/roles";
import Link from "next/link";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { loadView, trailNames, frameData, viewerRoles } from "@/ui/load";
import { StageLine, StageUnavailable } from "@/ui/StageLine";
import { criterionToAssess, loadPackageStage } from "@/ui/stage";
import { CriterionTable } from "./CriterionTable";
import { Gate, OverrideBadge, OverrideList, Panel, Shell, sha, type Override } from "@/ui/Shell";
import { ReviewActions, type GeneratedScopeContext } from "./ReviewActions";
import { ProofActions, type NamedRun } from "./ProofActions";
import type { GeneratedScope } from "@/domain/deliveries";
import type { EvidenceReviewer } from "@/domain/membership";
import { noNamedRun, placedRun, runPlaces, runStanding } from "@/ui/outcomes";
import { RunId } from "@/ui/RunId";
import { Plain, findingLabel } from "@/ui/refusal";
import { when } from "@/ui/ItemList";
import { Provenance, loadProvenances } from "@/ui/Provenance";
import { IndependentReviewForm } from "@/ui/IndependentReviewForm";
import type { IndependentReview } from "@/domain/independentReviews";
import { PROOF_CONTRACT_REFUSALS } from "@/domain/source";
import { REVIEWER_REFUSAL_TEXT, TEAM_CODES, UNCOUNTED_PROOF_TEXT, type TeamCase } from "@/domain/team";
import { TeamLabel, type TeamLabelView } from "@/ui/TeamLabel";
import { offScreen } from "@/ui/ModuleOff";
import type { GodEntry, GodProjectEntries } from "@/ops/godRecord";
import { GodBadges } from "@/app/god/GodEntries";
import { needsOtherReview, verdictText } from "@/ui/verdict";
import { declarationRoleText, findingStatusText, severityText } from "@/ui/storedWords";
import { PRIMARY } from "@/ui/primary";
export const dynamic = "force-dynamic";
type Sub = { id: string; version: number; revision_id: string; revision_rev: number; revision_sha256: string; is_current_revision: boolean; output_ref: string; output_sha256: string | null;
  tool_label: string | null; note: string | null; submitter: string; content_sha256: string; at: string;
  declarations: Array<{ id: string; email: string; role: string; agent_label: string | null }>;
  evidence: Array<{ id: string; criterion_id: string; result: string; result_schema?: number | null; summary: string; check_ref: string | null; object_sha256: string | null }>; blockers: string[];
  criteria: string[]; acceptance_blockers: string[]; scope_blockers: string[]; runs: string[]; named_runs: NamedRun[]; approver_contributed: boolean; review_present: boolean; is_latest: boolean;
  /** 0132 (review H-1): the own-contribution review condition as the gate applies it by the case (review_condition_met) */
  review_condition_met: boolean;
  /** migration owner_access: an assessment of this version that counts now is of the reader, in a project of two or more people (REQ-TEAM-03).
   *  When the reader accepts for the owner, an assessment of the owner counts too. Then the reader does not accept it. */
  assessed_by_reader?: boolean;
  /** the assessment is of the owner for whom the reader accepts */
  assessed_by_owner?: boolean;
  reviews: Array<{ id: string; reviewer: string; examined: string; at: string }>;
  independent_reviews: IndependentReview[];   // 0123 (REQ-TEAM-05, AC-81)
  decision: { id: string; verdict: string; actor: string; decided_at: string; subject_sha256: string; override: Override | null; generated_scope: GeneratedScope | null; rationale: string | null; team_label: TeamLabelView | null } | null;
  generated_scope: GeneratedScopeContext;
  overrides: Override[]; override_count: number;
  assessments: Array<{ id: string; criterion_id: string; version: number; verdict: string; rationale: string; assessor: string; at: string; versions: number }>;
  assessment_refusal: string | null;
  findings: Array<{ id: string; code: string; severity: string; criterion_id: string | null; text: string; raised_by: string; at: string; status: string; can_resolve: boolean;
    history: Array<{ version: number; status: string; rationale: string; by: string; at: string }> }> };
type View = { delivery: { id: string; project_id: string; title: string; created_at: string }; package: { id: string; title: string }; is_approver: boolean; can_add_version: boolean;
  evidence_reviewer: EvidenceReviewer; is_evidence_reviewer: boolean;
  is_god: boolean; override_rules: string[]; submissions: Sub[]; team_case: TeamCase; full_separation_required: boolean;
  /** 0185 (D-083): true when the reader is a current GOD holder and the organization owner is the approver. The reader accepts
   *  for the owner, and the decision names both; each version's review_condition_met is then the owner's, as gate2_accept decides
   *  for the owner. reader_member is false for a holder who is no member: the members' controls are not offered. */
  for_owner?: boolean; reader_member?: boolean };
// Generated scope (AC-42, T-EVID01-01): the condition Gate 2 checks, shown before the decision (inventory version, generated units,
// the revision's generation contracts, the regeneration runs for this exact output and their independent assessment) and, once
// decided, the statement the decision recorded — proof, not applicable (with the inventory version), overridden by GOD, or set aside by a GOD act (0275).
function GeneratedScopeInfo({ gs, decided, outputRef }: { gs: GeneratedScopeContext; decided: GeneratedScope | null; outputRef: string }) {
  return (
    <div>
      <div><strong>Generated scope</strong> — coverage inventory version {sha(gs.coverage_version, "inventory fingerprint")}; generated units: {gs.generated_units.length === 0 ? <em>none</em> : gs.generated_units.map((u) => <code key={u}>{u} </code>)}</div>
      {decided ? <div>Decision recorded generated scope as <strong>{decided.condition === "not_applicable" ? "not applicable" : decided.condition === "proof" ? "applicable — proved" : decided.condition === "god_act" ? "applicable — evidence sufficiency set aside by an override act" : "applicable — evidence sufficiency overridden"}</strong>{" "}
          against inventory {sha(decided.coverage_version, "inventory fingerprint")}; changed units: {decided.changed_units.join(", ")}
          {decided.applies && <> · generated: {(decided.generated_changes ?? []).join(", ")} · <details className="app-inline-block"><summary>manifest and run</summary><code>manifest {decided.contract_id ?? "—"} · run {decided.run_manifest_id ?? "—"}</code></details></>}
          {(decided.overridden_conditions ?? []).length > 0 && <> · {decided.condition === "god_act" ? "set aside" : "overridden"}: <Plain text={decided.overridden_conditions.join("; ")} /></>}</div>
        : <p><em><Term offered={OWN_MODULE_SCREEN}>Delivery acceptance (Gate 2)</Term> is refused unless the decision states the units this delivery changes against this inventory version. When any of them is generated scope,
          it needs the revision&apos;s generation contract and a regeneration run for the exact output <code>{outputRef}</code> that produced every changed generated unit,
          with all deciding checks passing and assessed by someone who is neither a contributor nor the submitter; otherwise the decision records &quot;not applicable&quot;.</em></p>}
      {/* only a named run can be cited (DEC-133): a run that matches the output only by a short or full id is listed below but cannot be */}
      {!decided && gs.generated_units.length > 0 && noNamedRun(gs.runs) && <p>Blocker if generated scope applies: <strong>no regeneration run this version names is recorded for output {outputRef}</strong>
        {gs.runs.length > 0 && <> (the runs below match it but are not named; delivery acceptance (Gate 2) cites only a named run, and a new version can name one)</>}.</p>}
      {/* each run of this output: whether this version names it (DEC-133: only a named run is cited), who recorded it and its scope (AC-29) */}
      {gs.runs.length > 0 && <ul>{gs.runs.map((r, i) => <li key={r.id}>{placedRun(r, i)} <RunId id={r.id} />, for {r.output_commit}:{" "}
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
  const moduleOff = await offScreen("/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const { projectId, packageId, deliveryId } = await params;
  const l = await loadView<View>("delivery_view", { p_delivery: deliveryId });
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const v = l.data; const base = `/projects/${projectId}/packages/${packageId}`;
  // the override acts whose subject is a version here or its acceptance, shown where that evidence appears (AC-GOD-02; T-GOD02-06, 0149)
  const ge = await loadView<GodProjectEntries>("god_entries_for_project", { p_project: v.delivery.project_id });
  const godEntries: GodEntry[] = "data" in ge ? ge.data.entries : [];
  // REQ-SRC-07 (5): each loaded submission, evidence item and assessment shows where it came from (0101 gives delivery_view the row ids)
  // one read for the page (pr427-provenance-rest; 0226). It covers the delivery and each submission, evidence item and
  // assessment. It also covers each declaration and review: 0227 gives their ids.
  const provs = await loadProvenances(projectId, [["deliveries", deliveryId] as const,
    ...v.submissions.flatMap((s) => [["submissions", s.id] as const, ...s.evidence.map((e) => ["evidence_items", e.id] as const), ...s.assessments.map((a) => ["assessments", a.id] as const),
      ...s.declarations.map((d) => ["submission_declarations", d.id] as const), ...s.reviews.map((r) => ["submission_reviews", r.id] as const)])]);
  const prov = provs.get(deliveryId) ?? null;
  const provOf = (id: string) => provs.get(id) ?? null;
  // one derived state per version: Gate 2 can still decide it (the latest version, on the current approved revision, undecided)
  const decidableOf = (s: Sub) => s.is_latest && s.is_current_revision && !s.decision;
  // one format for a version's line (e2ebase-review-lows item 6): the open version links its terms to help (REQ-DAY-08), a folded
  // earlier version's summary gives the same words as plain text
  const title = (s: Sub, linked = false) => {
    const t = (x: string) => (linked ? <Term offered={OWN_MODULE_SCREEN}>{x}</Term> : x);
    return <>{t("Version")} {s.version} — {s.output_ref}{s.decision ? <> — {t("Delivery acceptance (Gate 2)")}: {verdictText(s.decision.verdict)}</> : null}{s.is_current_revision ? "" : " — Out of date"}</>;
  };
  const latest = v.submissions.find((s) => s.is_latest) ?? v.submissions.at(-1);
  const earlier = v.submissions.filter((s) => s !== latest).sort((a, b) => b.version - a.version);
  // the one primary action (REQ-UI-04): the evidence reviewer's next assessment, else the next proof; the approver's acceptance when
  // nothing blocks (ReviewActions); the submitter's new version when the stage waits on it
  // who records assessments and proofs follows the package's case (REQ-TEAM-04): the approver on a one-person package
  const assessor = v.team_case === "one" ? v.is_approver : v.is_evidence_reviewer;
  const prover = v.team_case === "one" ? "the approver" : "the evidence reviewer";
  // the next criterion is the first one that a blocker asks to assess: not assessed yet, or to assess again (ux01-evidence-nb NB-2)
  const nextAssessment = (s: Sub) => { if (!assessor || !decidableOf(s) || s.assessment_refusal) return null;
    const open = new Set(s.acceptance_blockers.map(criterionToAssess)); return s.criteria.find((c) => open.has(c)) ?? null; };
  // the submitter's new version, when the stage waits on it, is the one primary: a submitter who is also the evidence reviewer
  // sees no second one (F-UX-01/02); else the next assessment, the next proof, then the requested review
  const primaryCriterion = (s: Sub) => (s === latest && !newVersionPrimary ? nextAssessment(s) : null);
  const primaryProof = (s: Sub) => (s === latest && !newVersionPrimary && decidableOf(s) && nextAssessment(s) === null ? s.named_runs.find((r) => r.can_prove && !r.proof)?.id ?? null : null);
  const member = v.reader_member !== false;
  const st = member ? await loadPackageStage(packageId) : null;   // only a member can read the package
  // only the delivery the stage is about (the package's newest version) asks for a new version (review M1)
  const newVersionPrimary = !!st && st.stage.stage === "new-version" && st.facts.delivery?.id === deliveryId && v.can_add_version;
  // the verdict's controls: the approver's, or a GOD holder's for the organization owner (D-083); the members' controls need a member
  const decides = v.is_approver || !!v.for_owner;
  const otherNeeded = (s: Sub) => needsOtherReview({ met: s.review_condition_met, decided: s.decision !== null, reviews: s.independent_reviews });
  const needsReviewOf = (s: Sub) => v.team_case !== "one" && !s.review_condition_met && !v.is_approver && member && !s.decision;
  const reviewPrimary = (s: Sub) => s === latest && needsReviewOf(s) && !newVersionPrimary && primaryCriterion(s) === null && !primaryProof(s);
  // the assessments first for whoever records them in the package's case (REQ-DAY-02; T-DAY01-03); every part stays on the screen
  const lay = await viewerRoles(projectId);
  const assessFirst = arrange("delivery", lay.roles, {}, lay.one).upFront[0] === "Assessments";
  const evidenceOf = (s: Sub) => <>
          <h3>Evidence by criterion</h3>
          <CriterionTable projectId={v.delivery.project_id} submissionId={s.id} submissionSha={s.content_sha256} criteria={s.criteria} evidence={s.evidence} assessments={s.assessments}
            assessmentRefusal={s.assessment_refusal} primaryCriterion={primaryCriterion(s)}
            provenance={Object.fromEntries([...s.evidence.filter((e) => provOf(e.id)).map((e) => [e.id, <Provenance p={provOf(e.id)} />]),
              ...s.assessments.filter((a) => provOf(a.id)).map((a) => [a.id, <Provenance p={provOf(a.id)} />])])} /></>;
  const version = (s: Sub) => { const decidable = decidableOf(s); return (<>
          {assessFirst && evidenceOf(s)}

          <GodBadges entries={godEntries} subjectKind="submissions" subjectId={s.id} decision={`version ${s.version}`} />
          {s.decision && <div><strong>Accepted at delivery acceptance (Gate 2)</strong> by {s.decision.actor} on {when(s.decision.decided_at)} — exact content {sha(s.decision.subject_sha256, "content fingerprint")}.{" "}
            <OverrideBadge decision="accepted" o={s.decision.override} /><GodBadges entries={godEntries} subjectKind="decisions" subjectId={s.decision.id} decision="accepted" /><TeamLabel view={s.decision.team_label} />{s.decision.rationale && <> Rationale: {s.decision.rationale}.</>} A later version inherits nothing from this decision.</div>}
          <div className="app-spaced">Implements revision <Link href={`${base}/revisions/${s.revision_id}`}>#{s.revision_rev}</Link> {sha(s.revision_sha256, "revision fingerprint")}{s.is_current_revision ? " (current approved)" : " — superseded; reconcile and resubmit against the current approved revision"} · output {sha(s.output_sha256, "output fingerprint")} · record {sha(s.content_sha256, "record fingerprint")}</div>
          <p>Submitted by {s.submitter} on {when(s.at)} · tool: {s.tool_label ?? "—"} (tool and submitter are not attribution)</p>
          <Provenance p={provOf(s.id)} />
          <p><strong>Accountable:</strong> {s.declarations.length === 0 ? <em>none declared</em> : s.declarations.map((d) => `${d.email} (${declarationRoleText(d.role)}${d.agent_label ? `, via ${d.agent_label}` : ""})`).join("; ")}</p>
          {s.declarations.filter((d) => provOf(d.id)).map((d) => <div key={d.id}><small>Declaration of {d.email} ({declarationRoleText(d.role)}): </small><Provenance p={provOf(d.id)} /></div>)}
          {s.reviews.filter((r) => provOf(r.id)).map((r) => <div key={r.id}><small>Review by {r.reviewer}: </small><Provenance p={provOf(r.id)} /></div>)}
          {!assessFirst && evidenceOf(s)}
          {s.findings.length > 0 && <><h3>Findings</h3><ul>{s.findings.map((f) => (
            <li key={f.id}>{findingLabel(f.code)} [{severityText(f.severity)}{f.criterion_id ? `, ${f.criterion_id}` : ""}] <strong>{findingStatusText(f.status)}</strong> — {f.text} <small>(raised by {f.raised_by})</small>
              {f.history.length > 0 && <ul>{f.history.map((h) => <li key={h.version}><small>{findingStatusText(h.status)} by {h.by}: {h.rationale} ({when(h.at)})</small></li>)}</ul>}</li>))}</ul></>}
          {/* blockers are Gate 2 blockers only on a version Gate 2 can still decide; on an accepted or earlier version they stay listed
              as open issues (tombstoned evidence, open findings), never as "no blockers" (REC-AUDIT-005 db-delivery-1#2, #4) */}
          {decidable ? (s.acceptance_blockers.length > 0 ? <><p><strong>Would block delivery acceptance (Gate 2):</strong></p><ul>{s.acceptance_blockers.map((b, i) => <li key={i}><Plain text={b} /></li>)}</ul></>
            : <p><strong>No acceptance blockers.</strong> Acceptance is still the project approver's explicit delivery acceptance (Gate 2).</p>)
            : s.acceptance_blockers.length > 0 && <><p><strong>Open issues on this version{s.decision ? " (the acceptance stands)" : " (this version cannot be accepted)"}:</strong></p>
              <ul>{s.acceptance_blockers.map((b, i) => <li key={i}><Plain text={b} /></li>)}</ul></>}
          <GeneratedScopeInfo gs={s.generated_scope} decided={s.decision?.generated_scope ?? null} outputRef={s.output_ref} />
          {/* REQ-J05-08 (AC-61): the runs this version names; beside each run whose proof can count and that has
              none that counts, the proof control for the person whom the package's case names; beside each other run, why it has none (AC-95) */}
          {/* each run keeps the number it has in the version's run list above (review R-2); a run of another output has none, as in run_name */}
          {s.named_runs.length > 0 && <><h3>Runs and proofs</h3><ul>{s.named_runs.map((r) => { const i = runPlaces(s.generated_scope.runs)(r.id); return (
            <li key={r.id}>{placedRun(r, i)} <RunId id={r.id} />{r.output_commit ? `, for ${r.output_commit}` : ""}:{" "}
              {r.proof ? <>proof <strong>{r.proof.verdict}</strong> by {prover} {r.proof.assessor} ({when(r.proof.at)})</>
                : r.uncounted_proof ? <>proof <strong>{r.uncounted_proof.verdict}</strong> by {prover} {r.uncounted_proof.assessor} ({when(r.uncounted_proof.at)}) <em>{UNCOUNTED_PROOF_TEXT.lead}{r.uncounted_proof.reason ? `: ${UNCOUNTED_PROOF_TEXT.reasons[r.uncounted_proof.reason]}` : ""}.</em></>
                : <em>no proof by {prover} yet</em>}
              {/* the reason stands on a version that Gate 2 can still decide; a proof by direct request is stored and does not count */}
              {decidable && r.contract_refusal && <p>A proof of this run does not count at delivery acceptance (Gate 2): {PROOF_CONTRACT_REFUSALS[r.contract_refusal]}. A version that changes generated units needs a proof that counts. To get one, the project approver records a generation contract for this revision. Then the submitter submits a new version that names a run of that contract.</p>}
              {decidable && r.reviewer_refusal && <p>{REVIEWER_REFUSAL_TEXT.lead} {REVIEWER_REFUSAL_TEXT.reasons[r.reviewer_refusal]}. {REVIEWER_REFUSAL_TEXT.way}</p>}
              {r.can_prove && <ProofActions run={r} place={i} generatedUnits={s.generated_scope.generated_units} primary={primaryProof(s) === r.id} />}</li>); })}</ul></>}
          {/* review_present: the review Gate 2 counts, by someone other than the current approver (C-11; 0109 own_review_present). It
              decides only an undecided version; a decided one lists its reviews, since its reviewer may be appointed approver later */}
          {/* one person (REQ-TEAM-03): the independent review of this exact version stands in for the other member's review */}
          {v.team_case === "one" && !s.decision && <p><strong><Term offered={OWN_MODULE_SCREEN}>Independent review</Term> of this exact version:</strong> {s.review_condition_met ? "recorded — it takes the place of the review by another member"
            : <em>required — {otherNeeded(s) ? "No independent review of this exact version that does not name you is recorded." : TEAM_CODES.independent_review_missing.sentence}</em>}</p>}
          {v.team_case !== "one" && s.approver_contributed && <p><strong>Own-contribution review (by another member):</strong> {(s.decision ? s.reviews.length === 0 : !s.review_present) ? <em>required — the approver contributed to this delivery, or answered for an agent account that did
            {s.reviews.length > 0 && " (the review on record is by the current approver, so it does not count)"}</em>
            : s.reviews.map((r) => `${r.reviewer}: ${r.examined}`).join("; ")}</p>}
          {s.overrides.length > 0 && <details><summary>Rule overrides on version {s.version} ({s.overrides.length})</summary><OverrideList overrides={s.overrides} title={`Rule overrides on version ${s.version}`} /></details>}
          {/* the independent review (REQ-TEAM-05): listed wherever recorded; recorded by the approver while the case is one person */}
          {(v.team_case === "one" || s.independent_reviews.length > 0) && <IndependentReviewForm projectId={v.delivery.project_id} kind="delivery" subjectId={s.id}
            subjectSha={s.content_sha256} reviews={s.independent_reviews} canRecord={v.is_approver && v.team_case === "one"} teamCase={v.team_case} fullSeparation={v.full_separation_required} decided={s.decision !== null} otherNeeded={otherNeeded(s)} />}
          <h3>Decision</h3>
          {v.for_owner && <p>You act for the organization owner, who is the approver here. You record the acceptance for the owner, and the decision names the owner and you.</p>}
          {decides && decidable && s.assessed_by_reader && <p>{s.assessed_by_owner
            ? "The organization owner, who is the approver here, recorded an assessment of this version that counts now. So nobody accepts it for the owner yet. Ask the evidence reviewer to record it again."
            : v.for_owner && v.is_evidence_reviewer
            ? "You recorded an assessment of this version that counts now, so you do not accept it. The organization owner, who is the approver here, can accept it."
            : "You recorded an assessment of this version that counts now, so you do not accept it yet. Ask the evidence reviewer to record it again. Then you can accept."}</p>}
          <ReviewActions deliveryId={deliveryId} submissionId={s.id} submissionSha={s.content_sha256} outputRef={s.output_ref} criteria={s.criteria} findings={s.findings.filter((f) => f.can_resolve).map((f) => ({ id: f.id, code: f.code, status: f.status }))}
            isApprover={decides} canAccept={decides && decidable && !s.assessed_by_reader} member={member}
            needsReview={needsReviewOf(s)} reviewPrimary={reviewPrimary(s)} blockers={s.acceptance_blockers} scopeBlockers={s.scope_blockers}
            projectId={v.delivery.project_id} isGod={v.is_god && decidable} overrideRules={v.override_rules}
            reviewRequired={!s.review_condition_met} oneCase={v.team_case === "one"} otherNeeded={otherNeeded(s)} overrides={s.overrides.filter((o) => o.subject_sha256 === s.content_sha256)}
            generatedScope={s.generated_scope} attributed={s.declarations.some((d) => d.role === "contributor")} />
          {s.note && <p><small>Note: {s.note}</small></p>}
  </>); };
  return (
    <Shell frame={frame} trail={[{ href: `/projects/${projectId}`, label: (await trailNames(projectId)).project }, { href: base, label: v.package.title }, { href: `${base}/deliveries/${deliveryId}`, label: v.delivery.title }]}>
      <h1>{v.delivery.title}</h1>
      <p data-purpose>One delivery, assessed, then accepted at delivery acceptance (Gate 2): the latest version open, earlier ones folded.</p>
      {st ? <StageLine stage={st.stage} label={st.label} projectId={projectId} packageId={packageId} viewer={{ member: true, approver: st.isApprover, evidenceReviewer: st.isEvidenceReviewer, submitter: st.submitter }} /> : <StageUnavailable member={member} />}
      <Provenance p={prov} />
      {/* REQ-TEAM-04: on a one-person package the approver assesses and no evidence reviewer is needed, so that step is not shown */}
      <p><strong>Who may assess:</strong> {v.team_case === "one" ? <>the project approver{v.is_approver ? " (you)" : ""}: on a one-person project the approver records the assessments and the regeneration proofs, with no evidence reviewer.</>
        : v.evidence_reviewer ? <>the project&apos;s evidence reviewer {v.evidence_reviewer.email}{v.is_evidence_reviewer ? " (you)" : ""}, designated by {v.evidence_reviewer.designated_by} since {when(v.evidence_reviewer.since)} — {v.team_case === "two" ? "on a two-person project also for what they contributed to, submitted or ran; never the approver." : "never a declared contributor, the submitter or the approver."}</>
        : <em>no evidence reviewer is designated — nobody can record assessments until the organization owner designates one, so delivery acceptance (Gate 2) stays blocked.</em>} Any member may raise a finding; the approver or the member who raised it resolves it.</p>
      <p>Submitted results are records, not acceptance. Acceptance is the project approver's delivery acceptance (Gate 2) of one exact version. {v.can_add_version ? <Link href={`${base}/deliveries/new?delivery=${v.delivery.id}`} {...(newVersionPrimary ? PRIMARY : {})}>Submit a new version</Link>
        : <small>Only this delivery&apos;s creator, its submitters and the humans they declared add a version to it; start a new delivery instead.</small>}</p>
      {/* the latest version open, earlier versions folded with everything they hold (REQ-UI-04) */}
      {latest && <Panel title={`Version ${latest.version}`}><p><strong>{title(latest, true)}</strong></p>{version(latest)}</Panel>}
      {earlier.length > 0 && <Panel title="Earlier versions">
        <p>Each earlier version keeps everything it held; nothing carries over to a later one.</p>
        {earlier.map((s) => <details key={s.id}><summary>{title(s)}</summary>{version(s)}</details>)}
      </Panel>}
    </Shell>
  );
}
