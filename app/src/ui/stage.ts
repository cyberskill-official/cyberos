// A package's stage for the screens that show it (REQ-UI-03 (5); T-UX01-05 to -07): the facts stageOf() reads, gathered from the
// views every current member of the project may already read — package_view, package_deliveries and the latest delivery's view —
// and nothing else. The project screen shows it per package; the package, revision and delivery screens show the same statement.
import { loadView } from "@/ui/load";
import { stageOf, type StageFacts, type StageStatement } from "@/ui/steps";

type Sub = { revision_id: string; is_latest: boolean; blockers: string[]; acceptance_blockers: string[]; decision: { verdict: string } | null };
/** `submitter`: the viewer may submit a new version of the latest delivery (the delivery view's can_add_version). */
export type PackageFacts = { facts: StageFacts; isApprover: boolean; isEvidenceReviewer: boolean; submitter: boolean };

/** The latest version's blockers, split by who clears them: the evidence reviewer (a criterion not yet assessed, an open blocking
 *  finding) or the submitter with a new version (the submission's own blockers, a criterion assessed as not satisfied).
 *  ponytail: read from the sentences acceptance_blockers writes; a code per blocker if those sentences ever change. */
export function deliveryFacts(id: string, s: Sub): NonNullable<StageFacts["delivery"]> {
  const a = s.acceptance_blockers ?? [];
  return { id, revisionId: s.revision_id, accepted: s.decision?.verdict === "accept",
    blockedOnSubmitter: (s.blockers ?? []).length > 0 || a.some((b) => /assessed as not satisfied/.test(b)),
    assessmentOpen: a.some((b) => /not yet assessed|blocking finding/.test(b)) };
}

/** The stage of one package and the viewer's roles, or null when a read failed (the screen then says so, never a guessed stage). */
export async function loadPackageStage(packageId: string): Promise<(PackageFacts & { stage: StageStatement }) | null> {
  const pv = await loadView<{ is_approver: boolean; authorization: string; package: { current_approved_revision: string | null };
    revisions: Array<{ id: string; rev: number; status: string }> }>("package_view", { p_package: packageId });
  if (!("data" in pv)) return null;
  const dl = await loadView<Array<{ id: string }>>("package_deliveries", { p_package: packageId });
  if (!("data" in dl)) return null;
  let delivery: StageFacts["delivery"] = null; let isEvidenceReviewer = false; let submitter = false;
  if (dl.data[0]) {
    const dv = await loadView<{ is_evidence_reviewer: boolean; can_add_version: boolean; submissions: Sub[] }>("delivery_view", { p_delivery: dl.data[0].id });
    if (!("data" in dv)) return null;
    const latest = dv.data.submissions.find((s) => s.is_latest) ?? dv.data.submissions.at(-1);
    if (latest) delivery = deliveryFacts(dl.data[0].id, latest);
    isEvidenceReviewer = dv.data.is_evidence_reviewer;
    submitter = dv.data.can_add_version;   // who may submit a new version, as the delivery view itself says
  }
  const facts: StageFacts = { revisions: pv.data.revisions, currentApproved: pv.data.package.current_approved_revision, authorization: pv.data.authorization, delivery };
  return { facts, isApprover: pv.data.is_approver, isEvidenceReviewer, submitter, stage: stageOf(facts) };
}
