// The read-only example (T-DAY01-08; REQ-DAY-09; plan §19 "Help and example"): one fixed, synthetic package declared in the code,
// shown at each of the nine stages. It is no record: nothing here is read from or written to a table, an export, an archive or a
// journal, and its values name no real project, person or record. Each stage's statement comes from stageOf() over the sample's
// facts, so the example says what the screens say.
import type { RoleId } from "@/ui/roles";
import type { Actor, Stage, StageFacts } from "@/ui/steps";

export const EXAMPLE_MARK = "Example, not a record";
export const EXAMPLE_PROJECT = "Example project";
export const EXAMPLE_PACKAGE = "Example package";

export type ExampleRevision = { id: string; rev: number; status: "draft" | "ready" | "approved" | "superseded" };
export type ExampleCriterion = { id: string; text: string; check: string };
export type ExampleEvidence = { criterion: string; result: "pass" | "fail"; assessment: string };
export type ExampleDelivery = { title: string; version: number; evidence: ExampleEvidence[]; state: string };
export type ExampleAt = { facts: StageFacts; revisions: ExampleRevision[]; delivery: ExampleDelivery | null };

export const EXAMPLE_CRITERIA: ExampleCriterion[] = [
  { id: "AC-1", text: "The example page opens.", check: "An automated check" },
  { id: "AC-2", text: "The example sends nothing.", check: "An automated check" },
];

const r1 = (status: ExampleRevision["status"]): ExampleRevision => ({ id: "example-rev-1", rev: 1, status });
const facts = (revisions: ExampleRevision[], more: Partial<StageFacts> = {}): StageFacts => ({
  revisions, currentApproved: revisions.some((r) => r.status === "approved") ? "example-rev-1" : null, authorization: "active", delivery: null, ...more,
});
const delivered = (d: { assessmentOpen: boolean; blockedOnSubmitter: boolean; accepted: boolean }) => ({ id: "example-delivery-1", revisionId: "example-rev-1", ...d });
const evidence = (a1: string, a2: string, r2: "pass" | "fail" = "pass"): ExampleEvidence[] => [
  { criterion: "AC-1", result: "pass", assessment: a1 }, { criterion: "AC-2", result: r2, assessment: a2 }];

/** The sample at each stage, in the order of STAGES. */
export const EXAMPLE: Record<Stage, ExampleAt> = {
  "no-revision": { facts: facts([]), revisions: [], delivery: null },
  drafting: { facts: facts([r1("draft")]), revisions: [r1("draft")], delivery: null },
  "plan-approval": { facts: facts([r1("ready")]), revisions: [r1("ready")], delivery: null },
  paused: { facts: facts([r1("approved")], { authorization: "paused" }), revisions: [r1("approved")], delivery: null },
  work: { facts: facts([r1("approved")]), revisions: [r1("approved")], delivery: null },
  "new-version": { facts: facts([r1("approved")], { delivery: delivered({ assessmentOpen: false, blockedOnSubmitter: true, accepted: false }) }), revisions: [r1("approved")],
    delivery: { title: "Example delivery", version: 1, evidence: evidence("satisfied", "not satisfied", "fail"), state: "blocked until a new version" } },
  "delivery-review": { facts: facts([r1("approved")], { delivery: delivered({ assessmentOpen: true, blockedOnSubmitter: false, accepted: false }) }), revisions: [r1("approved")],
    delivery: { title: "Example delivery", version: 1, evidence: evidence("satisfied", "not yet assessed"), state: "in review" } },
  "delivery-acceptance": { facts: facts([r1("approved")], { delivery: delivered({ assessmentOpen: false, blockedOnSubmitter: false, accepted: false }) }), revisions: [r1("approved")],
    delivery: { title: "Example delivery", version: 1, evidence: evidence("satisfied", "satisfied"), state: "waiting for the decision" } },
  accepted: { facts: facts([r1("approved")], { delivery: delivered({ assessmentOpen: false, blockedOnSubmitter: false, accepted: true }) }), revisions: [r1("approved")],
    delivery: { title: "Example delivery", version: 1, evidence: evidence("satisfied", "satisfied"), state: "accepted" } },
};

/** Who each role is in the sample, as the stage statements name their actors: the member wrote the plan and submitted the delivery. */
export const EXAMPLE_ACTORS: Record<RoleId, Actor[]> = {
  member: ["member", "submitter"], "project-approver": ["project approver"], "evidence-reviewer": ["evidence reviewer"],
  "approver-work-reviewer": ["member"], "organization-owner": [], "rule-override": [],
};
