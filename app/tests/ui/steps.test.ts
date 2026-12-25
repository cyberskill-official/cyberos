// T-UX01-02 (plan §6 rows 69 and 72, first part; AC-69): the stage function covers every declared stage, each with a statement
// and who takes it; the queue kinds cover every kind the home view returns; the primary-action table names every screen. The
// coverage check is a helper with a self-test: a seeded stage without a statement, and a seeded function that never reaches a
// declared stage, each make it fail.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PRIMARY_ACTIONS, QUEUE_GROUPS, QUEUE_KINDS, STAGES, primaryAction, queueSentence, stageOf, takesNextStep,
  type Screen, type Stage, type StageFacts, type StageStatement } from "@/ui/steps";
import { StepCounter, journeyFolder, journeyProblems, screenOf } from "../../e2e/support/steps";

const rev = (rev: number, status: string) => ({ id: `r${rev}`, rev, status });
const dl = (revisionId: string, x: { assessmentOpen?: boolean; blockedOnSubmitter?: boolean; accepted?: boolean } = {}) =>
  ({ id: "d1", revisionId, assessmentOpen: false, blockedOnSubmitter: false, accepted: false, ...x });
/** One package per declared stage, as its read view would show it. */
const SAMPLES: Record<Stage, StageFacts> = {
  "no-revision": { revisions: [], currentApproved: null, authorization: "active", delivery: null },
  drafting: { revisions: [rev(1, "draft")], currentApproved: null, authorization: "active", delivery: null },
  "plan-approval": { revisions: [rev(1, "approved"), rev(2, "ready")], currentApproved: "r1", authorization: "active", delivery: dl("r1") },
  paused: { revisions: [rev(1, "approved")], currentApproved: "r1", authorization: "paused", delivery: null },
  work: { revisions: [rev(1, "approved"), rev(2, "draft")], currentApproved: "r1", authorization: "active", delivery: null },
  "new-version": { revisions: [rev(1, "approved")], currentApproved: "r1", authorization: "active", delivery: dl("r1", { blockedOnSubmitter: true, assessmentOpen: true }) },
  "delivery-review": { revisions: [rev(1, "approved")], currentApproved: "r1", authorization: "active", delivery: dl("r1", { assessmentOpen: true }) },
  "delivery-acceptance": { revisions: [rev(1, "approved")], currentApproved: "r1", authorization: "active", delivery: dl("r1") },
  accepted: { revisions: [rev(1, "superseded"), rev(2, "approved")], currentApproved: "r2", authorization: "active", delivery: dl("r2", { accepted: true }) },
};

/** AC-69's check: every declared stage is reached by `fn` on some sample and has a title and a next step; a stage with an act
 *  names who takes it. Returns the problems, empty when it holds. */
function stageCoverage(stages: Record<string, { title: string; next: string; actor: string | null; action: string | null }>,
  fn: (f: StageFacts) => StageStatement, samples: StageFacts[]): string[] {
  const reached = new Set(samples.map((s) => fn(s).stage));
  return Object.entries(stages).flatMap(([k, s]) => [
    ...(reached.has(k as Stage) ? [] : [`${k}: never returned by the stage function`]),
    ...(s.title.trim() && s.next.trim() ? [] : [`${k}: no statement`]),
    ...(s.action && !s.actor ? [`${k}: an act without who takes it`] : []),
  ]);
}

describe("stages (AC-69)", () => {
  it("the stage function returns each declared stage on its sample, with its statement", () => {
    for (const [stage, f] of Object.entries(SAMPLES)) expect(stageOf(f), stage).toMatchObject({ stage, ...STAGES[stage as Stage] });
    expect(stageCoverage(STAGES, stageOf, Object.values(SAMPLES))).toEqual([]);
  });
  it("self-test: a seeded stage without a statement fails the check", () => {
    const seeded = { ...STAGES, drafting: { ...STAGES.drafting, next: " " } };
    expect(stageCoverage(seeded, stageOf, Object.values(SAMPLES))).toEqual(["drafting: no statement"]);
  });
  it("self-test: a seeded function that never reaches a declared stage fails the check", () => {
    const neverPaused = (f: StageFacts) => stageOf({ ...f, authorization: "active" });
    expect(stageCoverage(STAGES, neverPaused, Object.values(SAMPLES))).toEqual(["paused: never returned by the stage function"]);
  });
  it("targets: the revision waiting, the delivery, or where work goes on", () => {
    expect(stageOf(SAMPLES["plan-approval"]).target).toEqual({ screen: "revision", id: "r2" });
    expect(stageOf(SAMPLES.drafting).target).toEqual({ screen: "revision", id: "r1" });
    expect(stageOf(SAMPLES["delivery-review"]).target).toEqual({ screen: "delivery", id: "d1" });
    expect(stageOf(SAMPLES.work).target).toEqual({ screen: "new-delivery" });
    expect(stageOf(SAMPLES.accepted).target).toBeNull();
  });
  it("a delivery against an earlier revision leaves the current approved revision still to deliver", () => {
    const next = { revisions: [rev(1, "superseded"), rev(2, "approved")], currentApproved: "r2" };
    expect(stageOf({ ...next, authorization: "active", delivery: dl("r1", { accepted: true }) }).stage).toBe("work");
    expect(stageOf({ ...next, authorization: "active", delivery: dl("r1", { blockedOnSubmitter: true }) }).stage).toBe("work");
    expect(stageOf({ ...next, authorization: "paused", delivery: dl("r1", { accepted: true }) }).stage).toBe("paused");
  });
  it("a sibling revision left ready but out of date decides no stage once another is approved (F-UX-03)", () => {
    const stale = { ...rev(2, "ready"), out_of_date: true };
    const base = { revisions: [rev(1, "superseded"), stale, rev(3, "approved")], currentApproved: "r3", authorization: "active" };
    expect(stageOf({ ...base, delivery: null }).stage).toBe("work");
    expect(stageOf({ ...base, delivery: { ...dl("r3"), accepted: true } }).stage).toBe("accepted");
    expect(stageOf({ revisions: [{ ...rev(1, "draft"), out_of_date: true }], currentApproved: null, authorization: "active", delivery: null }).stage).toBe("no-revision");
  });
  it("the link goes to the viewer who takes the next step, and to nobody once accepted", () => {
    const member = { member: true, approver: false, evidenceReviewer: false, submitter: false };
    const approver = { member: true, approver: true, evidenceReviewer: false, submitter: false };
    expect(takesNextStep(stageOf(SAMPLES["new-version"]), member)).toBe(false);
    expect(takesNextStep(stageOf(SAMPLES["new-version"]), { ...member, submitter: true })).toBe(true);
    expect(takesNextStep(stageOf(SAMPLES.work), member)).toBe(true);
    expect(takesNextStep(stageOf(SAMPLES["plan-approval"]), member)).toBe(false);
    expect(takesNextStep(stageOf(SAMPLES["plan-approval"]), approver)).toBe(true);
    expect(takesNextStep(stageOf(SAMPLES["delivery-review"]), approver)).toBe(false);
    expect(takesNextStep(stageOf(SAMPLES.accepted), approver)).toBe(false);
  });
});

describe("work-queue kinds (REQ-J01-06)", () => {
  // the kinds the home view returns today, read from its SQL (T-UX01-04 adds `deliver`)
  const sql = readFileSync(fileURLToPath(new URL("../../supabase/schema.snapshot.sql", import.meta.url)), "utf8");
  const body = sql.slice(sql.indexOf("FUNCTION public.resume_view("), sql.indexOf("GRANT EXECUTE ON FUNCTION public.resume_view("));
  const returned = [...new Set([...body.matchAll(/'kind',\s*'([a-z_]+)'/g)].map((m) => m[1]))];
  it("every kind the home view returns has its group and act, and each group is declared", () => {
    expect(returned.length).toBeGreaterThan(10);
    expect(returned.filter((k) => !(k in QUEUE_KINDS))).toEqual([]);
    expect([...new Set(Object.values(QUEUE_KINDS).map((k) => k.group))].sort()).toEqual([...QUEUE_GROUPS].sort());
    expect(QUEUE_KINDS.deliver.group).toBe("in progress");
  });
  it("paused and blocked are acts of the project approver's turn, after the admission and before the override act (revision v0.35, DEC-541)", () => {
    const turn = Object.entries(QUEUE_KINDS).filter(([, k]) => k.group === "your turn").map(([kind]) => kind);
    expect(turn.slice(-4)).toEqual(["admission", "paused", "blocked", "god_act"]);
    // each sentence starts with the act that the screen behind the item marks as primary (REQ-J01-06, AC-66)
    expect(QUEUE_KINDS.paused.act).toBe(STAGES.paused.action);
    expect(QUEUE_KINDS.blocked.act).toBe("Resolve the blocking findings");
    expect(primaryAction("package", "project approver", "external work is paused, on the Work tab")).toBe(QUEUE_KINDS.paused.act);
    expect(primaryAction("revision", "project approver", "ready, or a draft whose readiness checks are overridden, and a blocking finding is open")).toBe("Resolve the finding");
  });
  it("one sentence: the act first, then the subject, the project and since when", () => {
    expect(queueSentence("decide", { subject: "revision 2 of Billing", project: "Pilot", since: "19 Nov 2026, 18:00 GMT+7" }))
      .toBe("Decide on the plan: revision 2 of Billing in Pilot, since 19 Nov 2026, 18:00 GMT+7.");
  });
});

describe("primary actions (REQ-UI-04)", () => {
  it("every screen is declared, and a lookup outside the table throws", () => {
    // every member of Screen, so the compiler names a screen added to the type and not to this list (ux01-evidence-nb2 NB-6:
    // "discovery" and "my-ai-keys" were missing)
    const every: Record<Screen, true> = { "sign-in": true, "my-work": true, project: true, draft: true, discovery: true, package: true, revision: true,
      submit: true, delivery: true, capabilities: true, coverage: true, "my-workstation": true, "my-ai-keys": true, organization: true, statement: true, "my-account": true };
    const screens = Object.keys(every) as Screen[];
    expect(screens.filter((s) => !PRIMARY_ACTIONS.some((r) => r.screen === s))).toEqual([]);
    expect(primaryAction("organization", "organization owner", "nobody waits")).toBeNull();
    expect(primaryAction("revision", "project approver", "ready, or a draft whose readiness checks are overridden")).toBe("Approve this plan");
    expect(() => primaryAction("revision", "anyone", "ready")).toThrow(/no primary action declared/);
  });
});

describe("step counter (AC-72; e2e/support/steps)", () => {
  const walk = (urls: string[], who = "member") => { const c = new StepCounter(); c.start(who); for (const u of urls) c.arrive(`http://app${u}`); return c; };
  it("counts a change of address or of tab, not the start, a reload or another query value", () => {
    expect(screenOf("http://app/projects/p?tab=work&x=1")).toBe("/projects/p?tab=work");
    const c = walk(["/", "/projects/p", "/projects/p", "/projects/p?x=1", "/projects/p?tab=records", "/projects/p/packages/k", "/projects/p/packages/k?tab=work"]);
    expect(c.count).toBe(4);
    expect(c.openings(/\/packages\/[^/]+$/)).toBe(1);   // a tab of the package screen is no new opening of it
    c.start("approver"); c.arrive("http://app/"); c.arrive("http://app/projects/p/packages/k");
    expect(c.count).toBe(5);
    expect(c.changes.at(-1)).toEqual({ who: "approver", from: "/", to: "/projects/p/packages/k" });
  });
  it("self-test: a seeded walk over the limits fails, the same walk within them passes", () => {
    const pkg = /\/packages\/[^/]+$/;
    const seeded = walk(["/", ...Array.from({ length: 13 }, (_, i) => (i % 2 ? "/projects/p/packages/k" : `/projects/p?tab=t${i}`))]);
    expect(journeyProblems(seeded, { maxChanges: 12, of: pkg, maxOpenings: 2 })).toEqual(["13 screen changes, more than 12", `6 openings of ${pkg}, more than 2`]);
    expect(seeded.count).toBe(13);
    expect(journeyProblems(walk(["/", "/projects/p", "/projects/p/packages/k"]), { maxChanges: 12, of: pkg, maxOpenings: 2 })).toEqual([]);
  });
});

// T-DAY01-01 (plan §6 row DAY-07, the stage function's part): the latest handoff and progress are optional facts; on "Approved,
// being built" they give the being-built sentence, elsewhere and when not gathered nothing; the nine stages and their order stay.
describe("being built: the latest handoff and progress as optional facts (REQ-DAY-03)", () => {
  const at = (x: string) => `@${x}`;
  it("the nine stages, in order, unchanged", () => {
    expect(Object.keys(STAGES)).toEqual(["no-revision", "drafting", "plan-approval", "paused", "work", "new-version", "delivery-review", "delivery-acceptance", "accepted"]);
  });
  it("not gathered: no sentence; gathered with none: no handoff yet; with both: who and when", () => {
    expect(stageOf(SAMPLES.work).building).toBeUndefined();
    expect(stageOf({ ...SAMPLES.work, handoff: null, progress: null }, at).building).toBe("No handoff was exported yet. No progress report yet.");
    expect(stageOf({ ...SAMPLES.work, handoff: { at: "t1", by: "a@x.test" }, progress: { status: "blocked", at: "t2", by: "b@x.test" } }, at).building)
      .toBe("Latest handoff exported @t1 by a@x.test. Latest progress report: blocked, by b@x.test, @t2.");
  });
  it("only on the stage being built", () => {
    for (const s of Object.keys(SAMPLES) as Stage[]) if (s !== "work")
      expect(stageOf({ ...SAMPLES[s], handoff: { at: "t", by: "a" }, progress: null }, at).building).toBeUndefined();
  });
});

// T-DAY01-09 (plan §6 rows DAY-07 and 83): the being-built sentence on My work's deliver item; ties in your turn by the declared
// kind order then subject; the delivery in review from its first submission until every criterion is assessed, naming who assesses
// in the package's case.
import { groupQueue as gq, REVIEW_ONE_PERSON } from "@/ui/steps";
describe("three lows (REQ-DAY-10, AC-83)", () => {
  it("items of your turn waiting since the same time: the declared order of the kinds, then the subject", () => {
    const at = "2026-11-03T00:00:00Z";
    const i = (kind: string, subject: string) => ({ kind, label: kind, at, subject });
    const g = gq({ admission: [], projects: [{ project_id: "p", name: "P", waiting: [i("question", "B"), i("decide", "Z"), i("question", "A"), i("assess", "C"), i("decide", "Y")] }] }, () => "");
    expect(g["your turn"].map((x) => `${x.kind}:${x.subject}`)).toEqual(["decide:Y", "decide:Z", "assess:C", "question:A", "question:B"]);
  });
  it("in review while a criterion is open, even with a blocker only the submitter clears; who assesses by case", () => {
    const d = (x: object) => ({ revisions: [rev(1, "approved")], currentApproved: "r1", authorization: "active", delivery: dl("r1", x) });
    expect(stageOf(d({ assessmentOpen: true, criterionOpen: true, blockedOnSubmitter: true })).stage).toBe("delivery-review");
    // every criterion assessed, one not satisfied, with a reviewer-side blocker too: a new version is asked for (review M-2)
    expect(stageOf(d({ assessmentOpen: true, criterionOpen: false, blockedOnSubmitter: true })).stage).toBe("new-version");
    expect(stageOf(d({ assessmentOpen: true })).actor).toBe("evidence reviewer");
    const one = stageOf({ ...d({ assessmentOpen: true }), teamCase: "one" });
    expect(one).toMatchObject({ stage: "delivery-review", actor: "project approver", next: REVIEW_ONE_PERSON.next });
    expect(stageOf({ ...d({ assessmentOpen: true }), teamCase: "two" }).actor).toBe("evidence reviewer");
    expect(stageOf(d({ blockedOnSubmitter: true })).stage).toBe("new-version");
  });
  it("My work's deliver item carries the latest handoff and progress report, or that none was exported", () => {
    const w = (x: object) => gq({ admission: [], projects: [{ project_id: "p", name: "P", waiting: [], in_progress: [{ kind: "deliver", label: "d", subject: "S", at: "t", ...x }] }] }, (t) => `@${t}`)["in progress"][0];
    expect(w({}).building).toBeUndefined();
    expect(w({ handoff: null, progress: null }).building).toBe("No handoff was exported yet. No progress report yet.");
    expect(w({ handoff: { at: "h", by: "a@x.test" }, progress: { status: "in progress", at: "p", by: "b@x.test" } }).building)
      .toBe("Latest handoff exported @h by a@x.test. Latest progress report: in progress, by b@x.test, @p.");
  });
});

// review R2-L-2: criterionOpen read from the database's own sentences (acceptance_blockers)
import { criterionToAssess, deliveryFacts } from "@/ui/stage";
describe("a criterion to assess, from the blocker sentences", () => {
  const f = (b: string[]) => deliveryFacts("d", { revision_id: "r", is_latest: true, blockers: [], acceptance_blockers: b, decision: null });
  it("not yet assessed, to reassess after the approver, or to assess again in the case: open; a not-satisfied criterion alone: not", () => {
    expect(f(["criterion AC-1 not yet assessed"]).criterionOpen).toBe(true);
    expect(f(["criterion AC-1 was assessed by the current approver; the evidence reviewer reassesses it (REQ-ACC-07)"]).criterionOpen).toBe(true);
    expect(f(["[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion AC-1: the person the case names assesses it again."]).criterionOpen).toBe(true);
    expect(f(["criterion AC-1 assessed as not satisfied"]).criterionOpen).toBe(false);
  });
  // a criterion id is free text (L-A review M-1): it can have a space or a line break, or hold the words of a blocker
  const forms = (id: string) => [`criterion ${id} not yet assessed`, `criterion ${id} was assessed by the current approver; the evidence reviewer reassesses it (REQ-ACC-07)`,
    `[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion ${id}: the person the case names assesses it again.`];
  it("the id of the criterion is read whole, whatever text it is", () => {
    for (const id of ["", "AC-1", "AC 1", " two  spaces ", "line\nbreak", "contributor", "AC 1 not yet assessed", "AC 1 assessed as not satisfied",
      "AC 1 was assessed by the current approver; the evidence reviewer reassesses it (REQ-ACC-07)", "AC. Criterion 2: the person the case names assesses it again."])
      for (const b of forms(id)) {
        expect(criterionToAssess(b), b).toBe(id);
        expect(f([b]), b).toMatchObject({ criterionOpen: true, blockedOnSubmitter: false, assessmentOpen: true });
      }
  });
  it("a blocker that asks for no assessment names no criterion, also when the id or a finding quotes one that does", () => {
    for (const b of ["criterion AC 1 assessed as not satisfied", "criterion AC 1 not yet assessed assessed as not satisfied", "criterion AC 1 not yet assessed has no evidence",
      "blocking finding F-1 open: Criterion AC-1: the person the case names assesses it again.", "blocking finding F-2 open: criterion AC-1 not yet assessed"])
      expect(criterionToAssess(b), b).toBeNull();
  });
  it("review 1b L-7: a scope blocker is sorted by the scope_blockers field: an address with the word contributor does not make it the submitter's", () => {
    const b = "1. clean-regeneration run recorded by contributor.synthetic@example.test worked on task T-ELSEWHERE-01, outside the approved revision's tasks: out-of-scope work cannot satisfy acceptance (AC-29)";
    const facts = deliveryFacts("d", { revision_id: "r", is_latest: true, blockers: [], acceptance_blockers: [b], scope_blockers: [b], decision: null });
    expect(facts).toMatchObject({ blockedOnSubmitter: false, assessmentOpen: true });
    expect(f([b]).blockedOnSubmitter).toBe(false);   // nor does the sentence alone
  });
  it("the words of an open blocking finding never give the next step to the submitter (L-A delta review M-1)", () => {
    for (const text of ["Tab order is wrong", "The contributor list is empty", "AC-1 has no evidence of a keyboard test", "docs are out of date",
      "criterion AC-1 has no evidence", "see below\ncriterion AC-1 has no evidence", "no accountable contributor declared (U-06, C-09)"])
      expect(f([`blocking finding F-1 open: ${text}`]), text).toMatchObject({ blockedOnSubmitter: false, assessmentOpen: true, criterionOpen: false });
  });
  it("each sentence that the server writes for the submitter is the submitter's, whatever the id of the criterion is", () => {
    const own = ["out of date: submitted against a revision that is not the package's current approved revision", "no accountable contributor declared (U-06, C-09)",
      ...["", "AC-1", "a b", "line\nbreak", "AC 1 not yet assessed"].flatMap((id) => ["has no evidence", "has no passing evidence", "assessed as not satisfied",
        "evidence attachment 0a1b2c3d4e5f is no longer bound to this project (tombstoned or missing)"].map((x) => `criterion ${id} ${x}`))];
    for (const b of own) expect(f([b]), b).toMatchObject({ blockedOnSubmitter: true, assessmentOpen: false, criterionOpen: false });
    // the sentences are the ones of the database, letter by letter
    const sql = readFileSync(fileURLToPath(new URL("../../supabase/schema.snapshot.sql", import.meta.url)), "utf8").replaceAll("''", "'");
    for (const x of [own[0], own[1], "criterion %s has no evidence", "criterion %s has no passing evidence", "criterion %s assessed as not satisfied",
      "criterion %s evidence attachment %s is no longer bound to this project (tombstoned or missing)", "blocking finding F-%s open: %s"]) expect(sql, x).toContain(`'${x}'`);
  });
});

// ux01-evidence-nb NB-3: the title "walk-queue: My work groups" made the folder "walk-queue:", a name that Windows does not permit
describe("the evidence folder of a walk", () => {
  it("is the first word of the title, in lower case, with letters, digits and hyphens only", () => {
    expect(["walk-queue: My work groups", "J-01 enter and administer", "UI-STATES 2 save conflict", "walk-main first draft"].map(journeyFolder)).toEqual(["walk-queue", "j-01", "ui-states", "walk-main"]);
    expect([undefined, "", ": x"].map(journeyFolder)).toEqual(["misc", "misc", "misc"]);
    expect(readFileSync(fileURLToPath(new URL("../../e2e/fixtures.ts", import.meta.url)), "utf8")).toContain("const journey = journeyFolder(this.info.titlePath[1]);");
  });
});
