"use client";
import type { ReactNode } from "react";
import Link from "next/link";
// Readiness, attribution, exact-subject review, Gate 1 (spec §6; §13 "stale client on a decision": the decision is refused
// and the current subject shown — never substituted), exports of the approved revision. T-GOD-02: GOD override panel
// (a current holder records an override of a process rule on this exact digest, REQ-J05-04) and Gate 1 citing an override in
// place of the C-11 review or the C-10 readiness condition; the verdict names it and is badged (§13, AC-34).
import { EXPORT_WARNING, ExportSummary, type ExportManifest } from "@/ui/ExportSummary";
import { useState } from "react";
import { api } from "@/ui/api";
import { readAnswer, stillListed } from "@/ui/outcomes";
import { useAction, type ActionCall } from "@/ui/announce";
import type { ApiResult } from "@/ui/api";
import { OverrideBadge, OverrideList, Panel, sha, type Override } from "@/ui/Panel";
import { StaleDecision } from "@/ui/StaleDecision";
import { downloadZip } from "@/ui/zip";
import { ENDED_TEXT_KEPT, Plain, idUsedAgain, refusal, ruleName } from "@/ui/refusal";
import { gateRules } from "@/domain/god";
import { when } from "@/ui/ItemList";
import { IndependentReviewForm } from "@/ui/IndependentReviewForm";
import type { IndependentReview } from "@/domain/independentReviews";
import type { TeamCase } from "@/domain/team";
import { TeamLabel, type TeamLabelView } from "@/ui/TeamLabel";
import { needsOtherReview, verdictText } from "@/ui/verdict";
import { PRIMARY } from "@/ui/primary";
import { CONTRIBUTION_KINDS } from "@/domain/valueSets";
import { CONTRIBUTION_TEXT, contributionText, severityText } from "@/ui/storedWords";

export type RevisionView = {
  revision: { id: string; package_id: string; project_id: string; rev: number; status: string; predecessor_id: string | null; content_sha256: string; ready_at: string | null; out_of_date: boolean };
  content: unknown; is_approver: boolean; is_god: boolean; actor_contributed: boolean; readiness_blockers: string[];
  /** 0185 (D-083): true when the reader is a current GOD holder and the organization owner is the approver. The reader records
   *  the verdict for the owner, and the decision names both; review_condition_met is then the owner's, as gate1_approve decides
   *  for the owner. reader_member is false for a holder who is no member: the members' controls are not offered. */
  for_owner?: boolean; reader_member?: boolean;
  /** 0132 (review M-1): the own-contribution review condition as gate1_approve applies it by the case (review_condition_met) */
  review_condition_met: boolean;
  /** the open blocking findings on the current content, as gate1_approve counts them (unresolved_blocking_findings; 0218) */
  unresolved_blocking_findings: number;
  contributions: Array<{ id: string; human_id: string; email: string; kind: string; agent_label: string | null }>;
  reviews: Array<{ id: string; reviewer_id: string; reviewer_email: string | null; examined: string; findings: unknown[]; blocking_count: number; subject_sha256: string; at: string;
    items: Array<{ seq: number; severity: string; text: string; can_resolve: boolean; raiser_can_resolve: boolean; blocks_gate1: boolean; resolution: { id: string; text: string; by: string; at: string } | null }> }>;
  decisions: Array<{ id: string; gate: number; verdict: string; actor_id: string; actor_email: string | null; decided_at: string; subject_sha256: string; override_id: string | null; override: Override | null; rationale: string | null; team_label: TeamLabelView | null }>;
  overrides: Override[]; override_rules: string[];
  current_approved_revision: string | null; members: Array<{ user_id: string; email: string }>;
  team_case: TeamCase; full_separation_required: boolean; independent_reviews: IndependentReview[];   // 0123 (REQ-TEAM-05, AC-81)
};

/** The revision screen's sections (T-UX01-06; REQ-UI-04): before approval (readiness, contributors, review), the plan approval, exports
 *  and more (trace, rule overrides), with the one primary action by viewer and state: a member marks a draft ready; a member other
 *  than the approver records the review while none is recorded on this content; the approver approves when it can be decided; after
 *  approval, the handoff is exported on the package's Work tab. `trace` and `projections` are the page's own parts, placed here. */
/** The result message of proposing an override (REQ-J05-04, REQ-UI-06; T-GOD02-04d, revision v0.26.6): the override is a GOD act, recorded only
 *  after its statement of the risks is approved, so the message says it is proposed and leads to the act's statement screen, where it
 *  is approved (REQ-UI-06). Its subject's fingerprint in detail (AC-70). `on` names the subject: content of a revision, or a version. */
export const overrideProposed = (rule: string, subject: string, actId: string, on: "content" | "version" = "content") =>
  <>Override of {ruleName(rule)} proposed on {on} {sha(subject)}: it is recorded only after its statement of the risks is approved. <a href={`/god/acts/${actId}`}>Read and approve the statement</a>.</>;

/** Findings of a review, one per line (T-PILOT01-03): each is numbered, so a blocking one can be resolved on its own (REQ-J03-06).
 *  A line that only says there is none ("none", "None.", "-", "n/a") is no finding: the approver guide says to write none in an
 *  empty section, and that word must not become an open finding (drill 2026-11-13, D6a). */
export const findingLines = (t: string) => t.split("\n").map((x) => x.trim()).filter((x) => x && !/^(?:none|-|n\/a)\.?$/i.test(x));
export function RevisionActions({ projectId, packageId, view: v, actorId, trace = null, projections = null }: { projectId: string; packageId: string; view: RevisionView; actorId: string;
  trace?: ReactNode; projections?: ReactNode }) {
  const rev = v.revision; const subject = rev.content_sha256;   // the digest this client loaded — cited on every decision
  const [chosen, setHuman] = useState(actorId); const human = stillListed(chosen, v.members);   // a member who left is not sent (stillListed)
  const [kind, setKind] = useState("authored"); const [agent, setAgent] = useState("");
  const [examined, setExamined] = useState(""); const [blockingText, setBlockingText] = useState(""); const [otherText, setOtherText] = useState("");
  const [resolutions, setResolutions] = useState<Record<string, string>>({}); const [gateRationale, setGateRationale] = useState("");
  const [rule, setRule] = useState("C-11"); const [rationale, setRationale] = useState("");
  const act = useAction({ lead: "Not done: ", ended: ENDED_TEXT_KEPT }); const { busy, s } = act;   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  const [stale, setStale] = useState<{ message: string; current?: string } | null>(null); const [decided, setDecided] = useState<{ verdict: string; actor_id: string; decided_at: string } | null>(null);
  const [exported, setExported] = useState<{ id: string; manifest: ExportManifest } | null>(null);
  // every action of the area closes the stale and already-decided notices first (ui-client-1#4)
  const run = (c: ActionCall, okMsg: ReactNode | ((r: ApiResult) => ReactNode), onOk?: () => void) => { setStale(null); setDecided(null); return act.run(c, okMsg, { onOk }); };
  // the refusal's way out (REC-AUDIT-005 ui-client-1#4): the notice closes and the page is read again, so a current view no longer says it is out of date
  const reload = () => { s.begin(); setStale(null); setDecided(null); s.say("Showing the current subject.", { refresh: true }); };

  const approve = (overrideId: string | null = null) => act.guard(async () => {
    s.begin(); setStale(null); setDecided(null);
    const r = await act.send({ url: `/api/v1/revisions/${rev.id}/approve`, key: "approve", body: { subjectSha256: subject, overrideId, rationale: gateRationale } });
    if (r.status === 412) {   // stale client: show the current subject, do not substitute
      const cur = readAnswer(await api(`/api/v1/revisions/${rev.id}/trace`));
      setStale({ message: r.data?.message ?? "subject changed", current: cur.data?.revision?.content_sha256 }); s.fail("Not approved: your view is out of date (see below)."); return;
    }
    if (r.status === 409 && !idUsedAgain(r)) { setDecided(r.data); s.fail("Not approved: already decided (see below)."); return; }
    if (!r.ok) { s.fail(refusal(r, "Not approved: ", "", { ended: ENDED_TEXT_KEPT })); return; }
    s.say(`Plan approval (Gate 1): approved, on this exact content.${r.data.override_rule ? ` ${ruleName(r.data.override_rule)} is overridden by the recorded override.` : ""}`, { refresh: true });
  });
  const exportBundle = () => act.guard(async () => {
    s.begin();
    const r = await act.send({ url: `/api/v1/exports`, key: "task-bundle-export", body: { kind: "task-bundle", scope: { revisionId: rev.id } } });
    if (!r.ok) { s.fail(refusal(r, "Not exported: ", "", { ended: ENDED_TEXT_KEPT })); return; }
    setExported({ id: r.data.export_id, manifest: r.data.manifest });   // what it contains, shown on screen (REC-AUDIT-004 F-060)
    downloadZip(`task-bundle-${r.data.export_id}`, r.data); s.say("Task bundle exported; its contents are listed above.", { refresh: true });
  });
  const reviewFindings = [...findingLines(blockingText).map((text) => ({ severity: "blocking", text })), ...findingLines(otherText).map((text) => ({ severity: "non_blocking", text }))];
  // the verdict's controls: the approver's, or a GOD holder's for the organization owner (D-083)
  const decides = v.is_approver || !!v.for_owner;
  // the members' controls: a GOD holder who is no member reads the screen only to record the owner's verdict
  const member = v.reader_member !== false;
  const canReview = !v.is_approver && member && rev.status === "ready";
  // overrides recorded on this exact digest, by the rule they stand in for (REQ-J05-04): C-11 review, C-10 readiness
  const onSubject = v.overrides.filter((o) => o.subject_sha256 === subject);
  const last = (xs: Override[]) => (xs.length ? xs[xs.length - 1] : null);
  const reviewOverride = last(onSubject.filter((o) => o.rule_id === "C-11"));
  const readinessOverride = last(onSubject.filter((o) => o.rule_id === "C-10"));
  // the gate's own condition by the case (review_condition_met): one person, the independent review of this exact content
  const oneCase = v.team_case === "one";
  const needsReview = !v.review_condition_met;
  const gate1Decided = v.decisions.some((d) => d.gate === 1);
  const otherNeeded = needsOtherReview({ met: v.review_condition_met, decided: gate1Decided, reviews: v.independent_reviews });
  const noReview = `No independent review of this exact content${otherNeeded ? " that does not name you" : ""}`;
  // an out-of-date revision is refused by gate1_approve through the same revision_out_of_date (0109), so it offers no Approve: the
  // panel says why and the way on instead (spec section 13 "reconciled resubmission path shown"; REC-AUDIT-005 db-gates-1#5)
  // gate1_approve reads the content of a ready revision again (0275), so a ready one that is not complete needs the readiness override, as a draft does.
  // No override stands in for a missing contribution
  const undeclared = rev.status === "ready" && v.contributions.length === 0;
  const incomplete = rev.status === "draft" || (rev.status === "ready" && !undeclared && v.readiness_blockers.length > 0);
  const decidable = !rev.out_of_date && !undeclared && (rev.status === "ready" || rev.status === "draft") && (!incomplete || readinessOverride !== null);
  const readyIncomplete = !rev.out_of_date && rev.status === "ready" && !decidable;
  // a draft the approver contributed to with no review by another member needs the readiness condition and the review overridden,
  // and a verdict names one override (spec section 6): gate1_approve refuses every verdict, so Approve is off (REC-AUDIT-005 db-gates-1#6)
  const twoOverrides = incomplete && needsReview;
  const reviewedOnSubject = v.reviews.some((r) => r.subject_sha256 === subject);
  // The view counts the open blocking findings on this content as gate1_approve does, and says which findings they are
  // (blocks_gate1; REQ-J03-06). The list below gives the one that this person resolves first, and whether a member who raised one
  // can still resolve it.
  const openCount = v.unresolved_blocking_findings;
  const openItems = v.reviews.flatMap((r) => r.items.filter((f) => f.blocks_gate1).map((f) => ({ ...f, key: `${r.id}:${f.seq}` })));
  // the first one that this person can resolve is their primary act: the approver's, and the act of the member who raised it
  // (REQ-UI-03 (3), REQ-J01-06, AC-66). A draft with a readiness override can be decided too, and its finding is resolved first
  const firstOpen = decidable && openCount > 0 ? openItems.find((f) => f.can_resolve)?.key : undefined;
  // this person can resolve none: the screen says who does, and names the member who raised one only while such a member can
  const askResolver = decidable && openCount > 0 && !firstOpen;
  const raiserCan = openItems.some((f) => f.raiser_can_resolve);
  // Approve is primary only where the verdict can be recorded. The revision is decidable and has no open blocking finding:
  // the view counts them as gate1_approve does. There are not two overrides, and no own-contribution review is missing.
  const approveIsPrimary = decides && decidable && v.unresolved_blocking_findings === 0 && !twoOverrides && (!needsReview || reviewOverride !== null);
  // a draft with readiness blockers (the queue's blockers item opens here; F-UX-01): the act that clears them is primary, declaring
  // the contribution when that is missing, else writing a new revision with the missing content (a revision's content never changes)
  // (an out-of-date revision has no primary act: mark_ready and Gate 1 refuse it; the way on is the package page, T-PILOT01-13)
  const blocked = !rev.out_of_date && (rev.status === "draft" || readyIncomplete) && v.readiness_blockers.length > 0 && !approveIsPrimary && !firstOpen;
  const declareIsPrimary = blocked && v.contributions.length === 0;
  const newRevisionIsPrimary = blocked && !declareIsPrimary;
  return (
    <>
      <Panel title="Before approval">
      {/* the checks block Mark ready and are no gate of their own (REQ-J03-04); said so that the line does not read as a contradiction of the list (day walk P-1) */}
      <section><h3>Readiness</h3><p>Mark ready needs every readiness check to pass. The checks are not a gate of their own.</p>
        {v.readiness_blockers.length ? <ul>{v.readiness_blockers.map((b) => <li key={b}><Plain text={b} /></li>)}</ul> : <p>All readiness checks pass.</p>}
        {newRevisionIsPrimary && <p>The missing content goes into a new revision: <Link href={`/projects/${projectId}/packages/${packageId}?revise=1#new-revision`} {...PRIMARY}>Write a new revision</Link></p>}
        {member && rev.status === "draft" && <button {...(!rev.out_of_date && v.readiness_blockers.length === 0 && !approveIsPrimary && !firstOpen ? PRIMARY : {})} onClick={() => void run({ url: `/api/v1/revisions/${rev.id}/ready`, key: "ready", body: { subjectSha256: subject } },
          // a 422 (blocked) is a refusal that the server stores under the id: it ends the intent, also after a lost answer, so a click
          // after a fix sends a new request (R2-L2; review of a64cd8a33, H-1)
          "Marked ready.")} disabled={busy || v.readiness_blockers.length > 0}>Mark ready for plan approval (Gate 1)</button>}
        {rev.ready_at && <p>Ready since {when(rev.ready_at)}</p>}
      </section>
      <section><h3>Accountable contributors</h3><p>Humans only: an agent&apos;s identity is not attribution.</p>
        {v.contributions.length ? <ul>{v.contributions.map((c) => <li key={c.id}>{c.email} — {contributionText(c.kind)}{c.agent_label ? ` (via ${c.agent_label})` : ""}</li>)}</ul>
          : <p>No contributor declared yet. Each human who authored, applied or directed this revision is declared here.</p>}
        {member && rev.status !== "approved" && rev.status !== "superseded" && <p>
          <select aria-label="Accountable human" value={human} onChange={(e) => setHuman(e.target.value)}>{!human && <option value="">(choose a person)</option>}{v.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}</select>{" "}
          <select aria-label="Contribution kind" value={kind} onChange={(e) => setKind(e.target.value)}>{CONTRIBUTION_KINDS.map((x) => <option key={x} value={x}>{CONTRIBUTION_TEXT[x]}</option>)}</select>{" "}
          <input aria-label="Agent used (optional)" value={agent} onChange={(e) => setAgent(e.target.value)} placeholder="Agent used (optional)" />{" "}
          <button disabled={busy || !human} {...(declareIsPrimary ? PRIMARY : {})} onClick={() => void run({ url: `/api/v1/revisions/${rev.id}/contributions`, key: "contribution", body: { humanId: human, kind, agentLabel: agent || null } }, "Contribution declared.")}>Declare the contribution</button></p>}
      </section>
      <section><h3>Review</h3><p>By a member other than the project approver, on this exact content.</p>
        {v.reviews.length === 0 && <p>No review recorded yet. A member other than the approver records one on this exact content.</p>}
        <ul>{v.reviews.map((r) => { const who = r.reviewer_email ?? r.reviewer_id; return <li key={r.id}>{who}: examined "{r.examined}" — blocking findings {r.blocking_count} on {sha(r.subject_sha256)}{r.subject_sha256 !== subject ? " (different subject)" : ""}
          {/* the review's findings with their resolution; the raiser or the approver resolves a finding once (REQ-J03-06, AC-50) */}
          {r.items.length > 0 && <ul>{r.items.map((f) => { const key = `${r.id}:${f.seq}`; return <li key={f.seq}>{f.seq}. [{severityText(f.severity)}] {f.text} —{" "}
            {f.resolution ? <span>{`resolved by ${f.resolution.by} at ${when(f.resolution.at)}: ${f.resolution.text}`}</span>
              : <strong>{f.blocks_gate1 ? "open (blocks plan approval, Gate 1)" : "open"}</strong>}
            {!f.resolution && f.can_resolve && (decidable || rev.status === "ready") && <>{" "}
              <input aria-label={`resolution of finding ${f.seq} in the review by ${who}`} value={resolutions[key] ?? ""} placeholder="What resolved it"
                onChange={(e) => setResolutions((cur) => ({ ...cur, [key]: e.target.value }))} />{" "}
              <button {...(key === firstOpen ? PRIMARY : {})} disabled={busy || !(resolutions[key] ?? "").trim()} onClick={() => void run({ url: `/api/v1/reviews/${r.id}/findings/${f.seq}/resolutions`, key: `finding-resolution:${key}`, stateful: true, body: { resolution: resolutions[key] } }, `Finding ${f.seq} resolved.`,
                () => setResolutions((cur) => ({ ...cur, [key]: "" })))}>Resolve the finding</button></>}</li>; })}</ul>}</li>; })}</ul>
        {canReview && <div className="app-fields">
          <input aria-label="What you examined" value={examined} onChange={(e) => setExamined(e.target.value)} placeholder="What you examined (files, sections, hashes)" className="app-w-md" />
          <label>Blocking findings, one per line (each blocks plan approval, Gate 1, until resolved)<br /><textarea value={blockingText} onChange={(e) => setBlockingText(e.target.value)} rows={2} className="app-w-md" /></label>
          <label>Other findings, one per line<br /><textarea value={otherText} onChange={(e) => setOtherText(e.target.value)} rows={2} className="app-w-md" /></label>
          <button {...(!rev.out_of_date && !reviewedOnSubject && !approveIsPrimary && !readyIncomplete ? PRIMARY : {})} onClick={() => void run({ url: `/api/v1/revisions/${rev.id}/reviews`, key: "review-record", body: { subjectSha256: subject, examined, findings: reviewFindings, blocking: findingLines(blockingText).length } }, "Review recorded.",
            () => { setBlockingText(""); setOtherText(""); })} disabled={busy || !examined.trim()}>Record review</button></div>}
      </section>
      {/* the independent review (REQ-TEAM-05): listed wherever recorded; recorded by the approver while the case is one person */}
      {(v.team_case === "one" || v.independent_reviews.length > 0) && <IndependentReviewForm projectId={projectId} kind="revision" subjectId={rev.id} subjectSha={subject}
        reviews={v.independent_reviews} canRecord={v.is_approver && v.team_case === "one"} teamCase={v.team_case} fullSeparation={v.full_separation_required} decided={gate1Decided} otherNeeded={otherNeeded} />}
      </Panel>
      {/* the override list and the override control moved to "More" below */}
      <Panel title="Plan approval">
        <p>The project approver&apos;s plan approval (Gate 1) of this exact content.</p>

        {v.decisions.length === 0 && <p>No plan approval (Gate 1) decision is recorded yet. The project approver decides on this exact content once it is ready.</p>}
        <ul>{v.decisions.map((d) => <li key={d.id}>{d.gate === 1 ? "Plan approval (Gate 1)" : "Delivery acceptance (Gate 2)"}: <strong>{verdictText(d.verdict)}</strong> by {d.actor_email ?? d.actor_id} at {when(d.decided_at)} on {sha(d.subject_sha256)}{" "}
          <OverrideBadge decision={d.verdict === "approve" ? "approved" : d.verdict} o={d.override} /><TeamLabel view={d.team_label} />{d.rationale && <> — rationale: {d.rationale}</>}</li>)}</ul>
        {v.for_owner && decidable && <p>You act for the organization owner, who is the approver here. You record this verdict for the owner, and the decision names the owner and you.</p>}
        {askResolver && <p>{openCount === 1 ? `1 unresolved blocking finding stops this plan approval: ask the project approver${raiserCan ? " or the member who raised it" : ""} to resolve it.`
          : `${openCount} unresolved blocking findings stop this plan approval: ask the project approver to resolve each finding${raiserCan ? ", or a member who raised one to resolve that one" : ""}.`}</p>}
        {decides && decidable && (
          <p>{needsReview && !reviewOverride && <span>{otherNeeded ? `${noReview} is recorded: the organization owner records one first.` : oneCase ? `${noReview} is recorded: record one first.` : "You contributed to this content: a review by another member is required first."} </span>}
            {needsReview && reviewOverride && !twoOverrides && <span>{oneCase ? noReview : "You contributed to this content; no review by another member"} — a recorded override of that review by {reviewOverride.actor_email} stands in for it. </span>}
            {incomplete && readinessOverride && <span>{rev.status === "draft" ? "Not ready" : "Not complete"} ({v.readiness_blockers.length} blocker(s)); a recorded override of the readiness condition by {readinessOverride.actor_email} stands in for it. </span>}
            <label>Rationale (one line){" "}<input aria-label="Gate 1 rationale (one line)" value={gateRationale} onChange={(e) => setGateRationale(e.target.value.replace(/[\r\n]+/g, " "))} maxLength={500} className="app-w-md" /></label><br />
            {(() => { const cite = incomplete ? readinessOverride : (needsReview ? reviewOverride : null); return (
              <button disabled={busy || !gateRationale.trim() || twoOverrides} {...(approveIsPrimary ? PRIMARY : {})} data-shown-value="subject to approve" onClick={() => void approve(cite?.id ?? null)}>{cite ? `Approve this plan ${subject.slice(0, 12)}… citing the override of ${ruleName(cite.rule_id)} (Gate 1)` : `Approve this plan ${subject.slice(0, 12)}… (Gate 1)`}</button>); })()}
            {twoOverrides && <small> This verdict would need two overrides, of the readiness condition and of the review by another member, and a verdict names one.
              To go on, make a new revision that can be marked ready, or ask the organization owner to appoint another approver.</small>}</p>)}
        {readyIncomplete && <p>{undeclared ? "This revision cannot be approved: no contributor is declared. To go on, declare the contribution above."
          : `This revision cannot be approved: its content is not complete. The readiness list above says what is missing. To go on, write a new revision with the missing content${needsReview ? "" : ", or ask the organization owner to record an override of the readiness condition"}.`}</p>}
        {!decides && decidable && <p>Awaiting the designated approver.</p>}
        {rev.out_of_date && <p>This revision cannot be approved: it builds on a revision that is no longer the current approved one.
          To go on, make a new revision from the current approved revision on the <a href={`/projects/${projectId}/packages/${packageId}`}>package page</a>.</p>}
        {stale && <StaleDecision message={stale.message} cited={subject} current={stale.current} onReload={reload} />}
        {decided && <div><strong>Already decided:</strong> {verdictText(decided.verdict)} by <details className="app-inline-block"><summary>the recorded person</summary><code>{decided.actor_id}</code></details> at {when(decided.decided_at)}. Retries manufacture nothing.</div>}
      </Panel>
      {(rev.status === "approved" || projections) && <Panel title="Exports">
        {rev.status === "approved" && <>
          <p><a href={`/projects/${projectId}/packages/${packageId}?tab=work`} {...PRIMARY}>Export the handoff</a> on the package&apos;s Work tab.</p>
          <p><button disabled={busy} onClick={() => void exportBundle()}>Download task bundle (identified; matches this approved revision)</button></p>
          <p><small>Scope: this approved revision and its tasks. The attachments it names are listed by SHA-256; their bytes are not included. {EXPORT_WARNING}</small></p>
          {exported && <ExportSummary manifest={exported.manifest} exportId={exported.id} />}</>}
        {projections && <details open><summary>Toolkit export</summary>{projections}</details>}
      </Panel>}
      <Panel title="More">
        {trace && <details><summary>Trace: each criterion with its tasks, deliveries, evidence, assessments and verdicts</summary>{trace}</details>}
        <details><summary>Rule overrides on this revision ({v.overrides.length})</summary><OverrideList overrides={v.overrides} title="Rule overrides on this revision" /></details>
        {v.is_god && rev.status !== "approved" && rev.status !== "superseded" && (
        <details><summary>Propose a rule override</summary>
          <p>This control offers the gate rules: the readiness condition, the review by another member and evidence sufficiency. Set aside another rule by an override act. The application records an override, and then shows it, only after the act's approver approves the statement of the risks of the act, never silently.</p>
          <p><select aria-label="Rule to override" value={rule} onChange={(e) => setRule(e.target.value)}>{v.override_rules.filter((r) => gateRules("revision").includes(r)).map((r) => <option key={r} value={r}>{ruleName(r)}</option>)}</select>{" "}
            <input aria-label="Override rationale" value={rationale} onChange={(e) => setRationale(e.target.value)} placeholder="Rationale (required)" className="app-w-md" />{" "}
            <button disabled={busy || !rationale.trim()} onClick={() => void run({ url: `/api/v1/revisions/${rev.id}/overrides`, key: "override-record", body: { projectId, rule, subjectSha256: subject, rationale } }, (r) => overrideProposed(rule, subject, r.data.act_id), () => setRationale(""))} data-shown-value="subject to override">Propose override on this content {subject.slice(0, 12)}…</button></p>
          <small>At plan approval (Gate 1) an override stands in for the readiness condition or for the review by another member; evidence sufficiency applies at delivery acceptance (Gate 2). Integrity rules are not offered here. An override act sets them aside.</small>
          <details><summary>Rules</summary><small>Readiness condition C-10, review by another member C-11, evidence sufficiency C-12 (SDD-GUI-04); integrity rules C-08, C-14, C-17, C-30; the override right is the GOD role (C-32).</small></details>
        </details>)}
      </Panel>
      {act.region}
    </>
  );
}
