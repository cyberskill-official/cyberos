// A package's stage for the screens that show it (REQ-UI-03 (5); T-UX01-05 to -07): the facts stageOf() reads, gathered from the
// views every current member of the project may already read — package_view, package_deliveries and the latest delivery's view —
// and nothing else. The project screen shows it per package; the package, revision and delivery screens show the same statement.
import { loadView } from "@/ui/load";
import { stageOf, type StageFacts, type StageStatement } from "@/ui/steps";
import type { TeamLabelView } from "@/ui/TeamLabel";
import type { TeamCase } from "@/domain/team";
import { when } from "@/ui/ItemList";

type Sub = { revision_id: string; is_latest: boolean; blockers: string[]; acceptance_blockers: string[]; scope_blockers?: string[]; decision: { verdict: string; team_label?: TeamLabelView | null } | null };
/** `submitter`: the viewer may submit a new version of the latest delivery (the delivery view's can_add_version). */
export type PackageFacts = { facts: StageFacts; isApprover: boolean; isEvidenceReviewer: boolean; submitter: boolean };

/** Blockers only the submitter clears, with a new version: the submission's own (no contributor declared, a criterion without
 *  evidence or without passing evidence, an attachment no longer bound, submitted against an earlier revision) and a criterion
 *  assessed as not satisfied. Each form is a sentence of submission_blockers or acceptance_blockers_unscoped, read from its start to
 *  its end: a finding, a criterion id and a run's name are free text, and their words never decide who acts (L-A delta review M-1). */
const SUBMITTER = /^out of date: submitted against a revision that is not the package's current approved revision$|^no accountable contributor declared \(U-06, C-09\)$|^criterion .* (?:has no evidence|has no passing evidence|assessed as not satisfied|evidence attachment [0-9a-f]+ is no longer bound to this project \(tombstoned or missing\))$/s;
/** A team-size blocker (`[team:<code>]`, migration 0126) is sorted by its code, never by its sentence: none is the submitter's (the
 *  case's assessor records it again, or S designates the evidence reviewer), so each keeps the delivery in review. */
const TEAM = /^\[team:[a-z_]+\]/;
/** A scope blocker (delivery_view's scope_blockers) is sorted by that field, never by its sentence: its sentence names the run by
 *  its recorder's address (0224), which is free text (review 1b L-7). None is the submitter's. */
const bySubmitter = (b: string, own: Set<string>, scope: Set<string>) => !TEAM.test(b) && !scope.has(b) && (own.has(b) || SUBMITTER.test(b));
/** The criterion that a blocker asks to assess, or null when the blocker asks for no assessment. The criterion is not yet assessed
 *  (acceptance_blockers' sentence), or it is one to assess again: the present approver assessed it, or the case does not permit the
 *  person who assessed it (review R2-L-2). The stage and the delivery screen's next assessment both read it (DEC-248).
 *  The id is free text: it can be empty, have a space or a line break, or hold the words of a blocker. So each form is read from the start of
 *  the sentence to its end, and the id is all the text between (L-A review M-1). */
const TO_ASSESS = /^criterion (.*) not yet assessed$|^criterion (.*) was assessed by the current approver; the evidence reviewer reassesses it \(REQ-ACC-07\)$|^\[team:assessor_not_allowed\] .+? Criterion (.*): the person the case names assesses it again\.$/s;
export const criterionToAssess = (blocker: string): string | null => { const m = TO_ASSESS.exec(blocker); return m ? m[1] ?? m[2] ?? m[3] : null; };
/** The latest version's blockers, split by who clears them: the submitter (SUBMITTER, and every one of the submission's own blockers)
 *  or else the evidence reviewer (a criterion not yet assessed or to reassess, an open blocking finding, a generated-scope proof). A
 *  blocker no pattern names counts as the evidence reviewer's, never as nothing left: the stage never says "decide" while Gate 2
 *  would still refuse.
 *  shortcut: each blocker but a scope or team blocker is read from its sentence; upgrade when a sentence of acceptance_blockers_unscoped changes (a code for each blocker) */
export function deliveryFacts(id: string, s: Sub): NonNullable<StageFacts["delivery"]> {
  const own = new Set(s.blockers ?? []); const scope = new Set(s.scope_blockers ?? []);
  const all = [...new Set([...(s.acceptance_blockers ?? []), ...own])];
  const submitter = all.filter((b) => bySubmitter(b, own, scope));
  return { id, revisionId: s.revision_id, accepted: s.decision?.verdict === "accept",
    blockedOnSubmitter: submitter.length > 0, assessmentOpen: all.length > submitter.length,
    // the delivery is in review until no criterion waits for an assessment (T-DAY01-09)
    criterionOpen: all.some((b) => criterionToAssess(b) !== null) };
}

/** The stage of one package and the viewer's roles, or null when a read failed (the screen then says so, never a guessed stage). */
/** `label`: the label of the verdict the stage stands on (REQ-TEAM-06): the latest delivery's acceptance, else the current approved
 *  revision's Gate 1 verdict; null when it has none. */
export async function loadPackageStage(packageId: string): Promise<(PackageFacts & { stage: StageStatement; label: TeamLabelView | null }) | null> {
  const pv = await loadView<{ is_approver: boolean; authorization: string; package: { current_approved_revision: string | null };
    revisions: Array<{ id: string; rev: number; status: string; out_of_date: boolean; team_label?: TeamLabelView | null }>;
    progress: Array<{ status: string; at: string; by_email?: string | null }> }>("package_view", { p_package: packageId });
  if (!("data" in pv)) return null;
  let delivery: StageFacts["delivery"] = null; let teamCase: TeamCase | null = null; let isEvidenceReviewer = false; let submitter = false; let accepted: TeamLabelView | null | undefined;
  // with no approved revision no delivery decides the stage, so the delivery reads are skipped
  const dl = pv.data.package.current_approved_revision ? await loadView<Array<{ id: string }>>("package_deliveries", { p_package: packageId }) : { actorId: "", data: [] as Array<{ id: string }> };
  if (!("data" in dl)) return null;
  if (dl.data[0]) {
    const dv = await loadView<{ is_evidence_reviewer: boolean; can_add_version: boolean; submissions: Sub[]; team_case?: TeamCase | null }>("delivery_view", { p_delivery: dl.data[0].id });
    if (!("data" in dv)) return null;
    const latest = dv.data.submissions.find((s) => s.is_latest) ?? dv.data.submissions.at(-1);
    if (latest) { delivery = deliveryFacts(dl.data[0].id, latest); if (latest.decision) accepted = latest.decision.team_label ?? null; }
    isEvidenceReviewer = dv.data.is_evidence_reviewer;
    submitter = dv.data.can_add_version;   // who may submit a new version, as the delivery view itself says
    teamCase = dv.data.team_case ?? null;
  }
  // the latest handoff export and progress report, for the stage "Approved, being built" (REQ-DAY-03; T-DAY01-09); a failed handoff
  // read leaves them out, so no sentence is shown rather than a wrong one
  const ho = pv.data.package.current_approved_revision ? await loadView<Array<{ at: string; by: string | null }>>("package_handoffs", { p_package: packageId }) : null;
  const latestProgress = pv.data.progress?.[0];
  const building = ho && "data" in ho ? { handoff: ho.data[0] ? { at: ho.data[0].at, by: ho.data[0].by } : null,
    progress: latestProgress ? { status: latestProgress.status, at: latestProgress.at, by: latestProgress.by_email ?? null } : null } : {};
  const facts: StageFacts = { revisions: pv.data.revisions, currentApproved: pv.data.package.current_approved_revision, authorization: pv.data.authorization, delivery, teamCase, ...building };
  const label = accepted !== undefined ? accepted : pv.data.revisions.find((r) => r.id === pv.data.package.current_approved_revision)?.team_label ?? null;
  return { facts, isApprover: pv.data.is_approver, isEvidenceReviewer, submitter, stage: stageOf(facts, when), label };
}
