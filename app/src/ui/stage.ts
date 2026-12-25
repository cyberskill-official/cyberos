// A package's stage for the screens that show it (REQ-UI-03 (5); T-UX01-05 to -07): the facts stageOf() reads, gathered from the
// views every current member of the project may already read — package_view, package_deliveries and the latest delivery's view —
// and nothing else. The project screen shows it per package; the package, revision and delivery screens show the same statement.
import { loadView } from "@/ui/load";
import { stageOf, type StageFacts, type StageStatement } from "@/ui/steps";
import type { TeamLabelView } from "@/ui/TeamLabel";
import type { TeamCase } from "@/domain/team";
import { blockerOf } from "@/domain/deliveries";
import { when } from "@/ui/ItemList";

type Sub = { revision_id: string; is_latest: boolean; blockers: string[]; acceptance_blockers: string[]; decision: { verdict: string; team_label?: TeamLabelView | null } | null };
/** `submitter`: the viewer may submit a new version of the latest delivery (the delivery view's can_add_version). */
export type PackageFacts = { facts: StageFacts; isApprover: boolean; isEvidenceReviewer: boolean; submitter: boolean };

/** The criterion that a blocker asks to assess, or null when the blocker asks for no assessment. The criterion is not yet assessed, or it
 *  is one to assess again: the present approver assessed it, or the case does not permit the person who assessed it (review R2-L-2).
 *  The code of the blocker decides (ACCEPTANCE_BLOCKERS, `assess`); only the id comes from the sentence.
 *  The id is free text: it can be empty, have a space or a line break, or hold the words of a blocker. So each form is read from the start of
 *  the sentence to its end, and the id is all the text between (L-A review M-1). */
const TO_ASSESS = /^\[sdd:criterion_not_assessed\] criterion (.*) not yet assessed$|^\[sdd:assessed_by_approver\] criterion (.*) was assessed by the current approver; the evidence reviewer reassesses it \(REQ-ACC-07\)$|^\[team:assessor_not_allowed\] .+? Criterion (.*): the person the case names assesses it again\.$/s;
export const criterionToAssess = (blocker: string): string | null => { const m = TO_ASSESS.exec(blocker); return m ? m[1] ?? m[2] ?? m[3] : null; };
/** The latest version's blockers, split by who clears them. The code of each blocker decides (ACCEPTANCE_BLOCKERS; REQ-J05-02, AC-101). */
export function deliveryFacts(id: string, s: Sub): NonNullable<StageFacts["delivery"]> {
  const all = [...(s.acceptance_blockers ?? []), ...(s.blockers ?? [])].map(blockerOf);
  return { id, revisionId: s.revision_id, accepted: s.decision?.verdict === "accept",
    blockedOnSubmitter: all.some((b) => b.turn === "submitter"), assessmentOpen: all.some((b) => b.turn === "evidence reviewer"),
    findingOpen: all.some((b) => b.turn === "finding resolver"),
    // a criterion not yet assessed, or one to assess again: the delivery is in review until each is done (T-DAY01-09)
    criterionOpen: all.some((b) => b.assess === true) };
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
  const dl = pv.data.package.current_approved_revision ? await loadView<Array<{ id: string; latest_at: string | null }>>("package_deliveries", { p_package: packageId }) : { actorId: "", data: [] as Array<{ id: string; latest_at: string | null }> };
  if (!("data" in dl)) return null;
  // the stage follows the delivery whose version is the newest, also when another delivery was created later (pr566-review-lows L4)
  const newest = [...dl.data].sort((a, b) => ((a.latest_at ?? "") < (b.latest_at ?? "") ? 1 : -1))[0];
  if (newest) {
    const dv = await loadView<{ is_evidence_reviewer: boolean; can_add_version: boolean; submissions: Sub[]; team_case?: TeamCase | null }>("delivery_view", { p_delivery: newest.id });
    if (!("data" in dv)) return null;
    const latest = dv.data.submissions.find((s) => s.is_latest) ?? dv.data.submissions.at(-1);
    if (latest) { delivery = deliveryFacts(newest.id, latest); if (latest.decision) accepted = latest.decision.team_label ?? null; }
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
