// Stages, next step, work-queue kinds and primary actions (plan §16, REQ-UI-03 (3) and (5), REQ-UI-04, REQ-J01-06; DEC-248:
// declared once). Declared by T-UX01-02, before any screen uses them: from T-UX01-04 to -08 the package, revision and delivery
// screens take a package's stage and next step only from stageOf(), the home screen its groups and sentences from QUEUE_KINDS,
// and each screen marks as primary the act PRIMARY_ACTIONS gives its viewer. The checks of plan §6 rows 68 to 70 read these
// same declarations. Nothing here reads or writes a record.
import type { TeamCase } from "@/domain/team";

/** The tab of a screen is this query value on the screen's own address; the first tab is the default (plan §16). */
export const TAB_PARAM = "tab";

export type Actor = "member" | "project approver" | "evidence reviewer" | "submitter";
export type Stage = "no-revision" | "drafting" | "plan-approval" | "paused" | "work" | "new-version" | "delivery-review" | "delivery-acceptance" | "accepted";
/** Where the next step is taken; the page builds the address from it. */
export type Target = { screen: "new-revision" } | { screen: "revision"; id: string } | { screen: "work" } | { screen: "new-delivery" } | { screen: "delivery"; id: string };

/** What the stage function reads: records every member of the project may already read (the package's view, and the view of
 *  its latest delivery for that delivery's revision, its blockers and its acceptance); the screens gather them. */
export type StageFacts = {
  /** `out_of_date`: the package view's own label; such a revision can no longer be approved or completed, so it decides no stage. */
  revisions: Array<{ id: string; rev: number; status: string; out_of_date?: boolean }>;
  currentApproved: string | null;
  authorization: string;
  /** The delivery of the package whose version is the newest, if any: the revision its latest version was submitted against; whether a criterion
   *  still waits for the evidence reviewer's assessment; whether a blocker that its submitter clears with a new version is open
   *  (the declaration of each blocker says so: ACCEPTANCE_BLOCKERS in @/domain/deliveries); whether it is accepted. */
  delivery: { id: string; revisionId: string; assessmentOpen: boolean; blockedOnSubmitter: boolean; accepted: boolean;
    /** T-DAY01-09: a criterion of the version is not yet assessed (the delivery is in review until every one is, REQ-DAY-10). */
    criterionOpen?: boolean;
    /** A blocking finding is open. The project approver or the person who raised it resolves it (REQ-J05-02). */
    findingOpen?: boolean } | null;
  /** Optional (REQ-DAY-03; T-DAY01-01): the package's latest handoff export and progress report, null when there is none. A screen
   *  that gathers them gets the "being built" sentence on the stage "Approved, being built"; one that does not, none. */
  handoff?: Building["handoff"];
  progress?: Building["progress"];
  /** Optional (T-DAY01-09, REQ-TEAM-04): the package's case, which says who assesses a delivery in review. */
  teamCase?: TeamCase | null;
};
/** The latest handoff export and progress report of a package (resume_view's "deliver" item, package_handoffs, package_view). */
export type Building = { handoff: { at: string; by: string | null } | null; progress: { status: string; at: string; by: string | null } | null };
export type StageStatement = { stage: Stage; title: string; next: string; actor: Actor | null; action: string | null; target: Target | null;
  /** During "Approved, being built", when the facts carry them: the latest handoff and progress report in one sentence (REQ-DAY-03). */
  building?: string | null };

/** The latest handoff (when, by whom) and progress report (status, by whom, when), or that no handoff was exported yet (REQ-DAY-03).
 *  `at` formats a time; the screens pass the one they show times with. */
export function buildingSentence(b: Building, at: (t: string) => string): string {
  const h = b.handoff ? `Latest handoff exported ${at(b.handoff.at)}${b.handoff.by ? ` by ${b.handoff.by}` : ""}.` : "No handoff was exported yet.";
  const p = b.progress ? ` Latest progress report: ${b.progress.status}${b.progress.by ? `, by ${b.progress.by}` : ""}, ${at(b.progress.at)}.` : " No progress report yet.";
  return h + p;
}

/** The declared stages in their order, each with its title, its next step and who takes it (AC-69: none without a statement). */
export const STAGES: Record<Stage, Omit<StageStatement, "stage" | "target">> = {
  "no-revision": { title: "No plan yet", next: "A member writes the first revision of the plan.", actor: "member", action: "Write the first revision" },
  drafting: { title: "Plan being written", next: "A member completes the revision and marks it ready for plan approval.", actor: "member", action: "Open the revision" },
  "plan-approval": { title: "Waiting for plan approval", next: "The project approver decides on the revision at Plan approval (Gate 1).", actor: "project approver", action: "Open the revision to decide" },
  paused: { title: "External work paused", next: "The project approver resumes external work when it may go on.", actor: "project approver", action: "Resume external work" },
  work: { title: "Approved, being built", next: "A member hands the work off and submits a delivery.", actor: "member", action: "Submit a delivery" },
  "new-version": { title: "Delivery needs a new version", next: "The submitter submits a new version that clears what blocks acceptance.", actor: "submitter", action: "Submit a new version" },
  "delivery-review": { title: "Delivery in review", next: "The evidence reviewer assesses the delivery against each criterion.", actor: "evidence reviewer", action: "Open the delivery" },
  "delivery-acceptance": { title: "Waiting for delivery acceptance", next: "The project approver decides on the delivery at Delivery acceptance (Gate 2).", actor: "project approver", action: "Open the delivery to decide" },
  accepted: { title: "Delivery accepted", next: "Nothing waits. A new revision starts the next change.", actor: null, action: null },
};

/** Who assesses a delivery in review in a one-person package (REQ-TEAM-04): the project approver, with no evidence reviewer. */
export const REVIEW_ONE_PERSON = { next: "The project approver assesses the delivery against each criterion: on a one-person project there is no evidence reviewer.", actor: "project approver" } as const;

/** Who acts when only a blocking finding stops the acceptance (REQ-J05-02): the approver or the raiser, not the evidence reviewer. */
export const REVIEW_FINDING = { next: "The project approver, or the person who raised it, resolves the open blocking finding.", actor: "project approver" } as const;

/** The one function from a package's read view to its stage and next step (REQ-UI-03 (5)). A revision ready for plan approval
 *  comes first: a decision waits on it whatever else the package holds. */
export function stageOf(f: StageFacts, at: (t: string) => string = (t) => t): StageStatement {
  const s = stageOnly(f);
  return s.stage === "work" && f.handoff !== undefined ? { ...s, building: buildingSentence({ handoff: f.handoff, progress: f.progress ?? null }, at) } : s;
}
function stageOnly(f: StageFacts): StageStatement {
  const latest = [...f.revisions].filter((r) => r.status !== "superseded" && !r.out_of_date).sort((a, b) => b.rev - a.rev);
  const ready = latest.find((r) => r.status === "ready");
  const at = (stage: Stage, target: Target | null): StageStatement => ({ stage, ...STAGES[stage], target });
  if (ready) return at("plan-approval", { screen: "revision", id: ready.id });
  if (!f.currentApproved) {
    const draft = latest.find((r) => r.status === "draft");
    return draft ? at("drafting", { screen: "revision", id: draft.id }) : at("no-revision", { screen: "new-revision" });
  }
  // a delivery against an earlier revision is not one of the current approved revision: that work is still to deliver
  const d = f.delivery && f.delivery.revisionId === f.currentApproved ? f.delivery : null;
  if (!d) return f.authorization === "paused" ? at("paused", { screen: "work" }) : at("work", { screen: "new-delivery" });
  if (d.accepted) return at("accepted", null);
  // from the first submission until every criterion is assessed the delivery is in review, named by who assesses in the package's
  // case (REQ-DAY-10, AC-83; T-DAY01-09); a new version is asked for once the assessments are recorded
  const review = () => { const s = at("delivery-review", { screen: "delivery", id: d.id }); return f.teamCase === "one" ? { ...s, ...REVIEW_ONE_PERSON } : s; };
  if (d.criterionOpen) return review();
  if (d.blockedOnSubmitter) return at("new-version", { screen: "delivery", id: d.id });
  if (d.assessmentOpen) return review();
  if (d.findingOpen) return { ...at("delivery-review", { screen: "delivery", id: d.id }), ...REVIEW_FINDING };
  return at("delivery-acceptance", { screen: "delivery", id: d.id });
}

/** The package's Work tab, where the approver resumes external work: the one place that knows its address (targetHref, groupQueue). */
const workTab = (packageHref: string) => `${packageHref}?tab=work`;
/** The address of a stage's target on the package's screens (the new-revision form and the work are parts of the package screen). */
export function targetHref(projectId: string, packageId: string, t: Target): string {
  const base = `/projects/${projectId}/packages/${packageId}`;
  switch (t.screen) {
    case "revision": return `${base}/revisions/${t.id}`;
    case "delivery": return `${base}/deliveries/${t.id}`;
    case "new-delivery": return `${base}/deliveries/new`;
    case "new-revision": return `${base}#new-revision`;
    case "work": return workTab(base);
  }
}

/** Whether this viewer takes the next step, so the statement carries the link (REQ-UI-03 (5)). */
export const takesNextStep = (s: StageStatement, viewer: { member: boolean; approver: boolean; evidenceReviewer: boolean; submitter: boolean }) =>
  s.actor === "member" ? viewer.member : s.actor === "project approver" ? viewer.approver : s.actor === "evidence reviewer" ? viewer.evidenceReviewer
    : s.actor === "submitter" ? viewer.submitter : false;

// ---- the work queue (REQ-J01-06) ----
export type QueueGroup = "your turn" | "in progress" | "for your information";
export const QUEUE_GROUPS: QueueGroup[] = ["your turn", "in progress", "for your information"];
/** Each kind of item the home view returns, with its group and the act its sentence starts with (plan §16 "Work queue"). */
export const QUEUE_KINDS = {
  decide: { group: "your turn", act: "Decide on the plan" },
  accept: { group: "your turn", act: "Decide on the delivery" },
  assess: { group: "your turn", act: "Assess the delivery" },
  proof: { group: "your turn", act: "Record a proof of the run" },
  review_needed: { group: "your turn", act: "Review the revision" },
  delivery_review_needed: { group: "your turn", act: "Review the delivery" },
  question: { group: "your turn", act: "Answer the question" },
  conflict: { group: "your turn", act: "Reconcile the save conflict" },
  proposal: { group: "your turn", act: "Apply or discard the proposal" },
  blockers: { group: "your turn", act: "Clear the readiness blockers" },
  admission: { group: "your turn", act: "Admit the person waiting" },
  // revision v0.35 (DEC-541, REQ-J01-06): the project approver resumes the work, or resolves what stops the plan approval
  paused: { group: "your turn", act: "Resume external work" },
  blocked: { group: "your turn", act: "Resolve the blocking findings" },
  // revision v0.26.8 (REQ-GOD-09, REQ-J01-06): an override act that waits for this person's approval; it names no project
  god_act: { group: "your turn", act: "Decide on the override act" },   // true also for an act that is out of date (review 2 M-1 of batch D2)
  deliver: { group: "in progress", act: "Hand off or deliver the approved work" },
  review_recorded: { group: "for your information", act: "A review was recorded" },
  assessment: { group: "for your information", act: "An assessment was recorded" },
  finding: { group: "for your information", act: "A finding was raised" },
} as const satisfies Record<string, { group: QueueGroup; act: string }>;
export type QueueKind = keyof typeof QUEUE_KINDS;
/** The detail of an admission item whose person's admission ended (DB1-9; markEndedAdmissions in @/domain/membership sets it). */
export const ADMISSION_ENDED = "admission ended";
/** The count line of admission (DB1-9), on the Organization screen and in S's setup steps. A person whose admission ended is
 *  listed among the people waiting (REQ-KEY-09), but the line does not count that person as waiting: it names the ended
 *  admissions apart. Null when nobody is listed. */
export function admissionCount(waiting: number, ended: number): string | null {
  const parts = [waiting === 0 ? null : waiting === 1 ? "One person waits for admission." : `${waiting} people wait for admission.`,
    ended === 0 ? null : ended === 1 ? "The admission of one person ended." : `The admissions of ${ended} people ended.`].filter(Boolean);
  return parts.length === 0 ? null : parts.join(" ");
}
/** The act of an item. An admission item of a person whose admission ended is not a person waiting: its act is to admit the
 *  person again (DB1-9). */
export const queueAct = (kind: QueueKind, detail?: string | null): string =>
  kind === "admission" && detail === ADMISSION_ENDED ? "Admit the person again" : QUEUE_KINDS[kind].act;
/** One item as one sentence: the act, its subject (with its detail), the project, and since when (REQ-J01-06). An override act's
 *  item names the operation and the subject, and no project (`project` null; revision v0.26.8). */
export const queueSentence = (kind: QueueKind, x: { subject: string; project: string | null; since: string; detail?: string | null }) =>
  `${queueAct(kind, x.detail)}: ${x.subject}${x.detail ? ` (${x.detail})` : ""}${x.project === null ? "" : ` in ${x.project}`}${x.since ? `, since ${x.since}` : ""}.`;

/** An item of the home view (resume_view, 0112): the values the sentence is made of, and the record it opens. */
export type QueueItem = { kind: string; label: string; href?: string; at?: string | null; subject?: string | null; package?: string | null; detail?: string | null;
  team_case?: TeamCase | null };   // 0127: a decide or accept item's case, shown in the label's words (REQ-TEAM-06)
export type QueueView = { projects: Array<{ project_id: string; name: string; waiting: QueueItem[]; in_progress?: Array<QueueItem & Partial<Building>> }>; admission: QueueItem[];
  /** The override acts that wait for this person's approval (resume_view; revision v0.26.8), only while SDD is on. */
  god_acts?: QueueItem[] };
export type GroupedItem = { kind: string; href?: string; at?: string | null; act: string; sentence: string; team_case?: TeamCase | null;
  /** The item's subject, for the order of ties (T-DAY01-09); the "deliver" item's being-built sentence (REQ-DAY-03). */
  subject?: string; building?: string };
/** The three groups of My work (REQ-J01-06): your turn, the longest waiting first; in progress; for your information, newest first.
 *  A kind this file does not declare keeps the view's own label, under "for your information", so nothing the view returns is lost. */
export function groupQueue(v: QueueView, since: (at?: string | null) => string): Record<QueueGroup, GroupedItem[]> {
  const out: Record<QueueGroup, GroupedItem[]> = { "your turn": [], "in progress": [], "for your information": [] };
  const add = (w: QueueItem, project: string | null) => {
    const k = QUEUE_KINDS[w.kind as QueueKind];
    if (!k) { out["for your information"].push({ kind: w.kind, href: w.href, at: w.at, act: w.label, sentence: w.label }); return; }
    const b = w as QueueItem & Partial<Building>;
    // work can be paused in every stage, and only the Work tab marks Resume as primary in every stage (AC-66)
    const href = w.kind === "paused" && w.href ? workTab(w.href) : w.href;
    out[k.group].push({ kind: w.kind, href, at: w.at, act: queueAct(w.kind as QueueKind, w.detail), subject: w.subject ?? w.label,
      sentence: queueSentence(w.kind as QueueKind, { subject: w.subject ?? w.label, project, since: since(w.at), detail: w.detail }),
      ...(w.team_case ? { team_case: w.team_case } : {}),
      // the "deliver" item during "Approved, being built": the latest handoff and progress report (REQ-DAY-03; 0136)
      ...(w.kind === "deliver" && b.handoff !== undefined ? { building: buildingSentence({ handoff: b.handoff ?? null, progress: b.progress ?? null }, since) } : {}) });
  };
  for (const p of v.projects) for (const w of [...p.waiting, ...(p.in_progress ?? [])]) add(w, p.name);
  for (const w of v.admission) add(w, "the organization");
  for (const w of v.god_acts ?? []) add(w, null);
  const t = (x: GroupedItem) => (x.at ? Date.parse(x.at) : 0);
  // items waiting since the same time: the declared order of the kinds, then the subject (REQ-DAY-10, AC-83; T-DAY01-09)
  const order = Object.keys(QUEUE_KINDS); const k = (x: GroupedItem) => order.indexOf(x.kind);
  out["your turn"].sort((a, b) => t(a) - t(b) || k(a) - k(b) || (a.subject ?? "").localeCompare(b.subject ?? "")); out["in progress"].sort((a, b) => t(a) - t(b)); out["for your information"].sort((a, b) => t(b) - t(a));
  return out;
}

/** The tab's title with the count first, zero included, "not known" when it cannot be read (REQ-DAY-04; review L-1); signed out
 *  the product name alone (TITLE). The server
 *  renders it with the screen (the root layout's metadata) and the frame's count part sets it again on each refresh. */
export const TITLE = "CyberOS — SDD";
export const titleFor = (n: number | null) => `(${n === null ? "not known" : n}) ${TITLE}`;

/** The count of waiting items (REQ-DAY-04; ADR-012 point 1; DEC-248 clause 2): the length of My work's *your turn* group, from
 *  groupQueue itself, so the frame, the count's route, the notice job and My work cannot differ. */
export const turnCount = (v: QueueView): number => groupQueue(v, () => "")["your turn"].length;

// ---- primary actions (REQ-UI-04) ----
export type Screen = "sign-in" | "my-work" | "project" | "draft" | "discovery" | "package" | "revision" | "submit" | "delivery" | "capabilities" | "coverage" | "my-workstation" | "my-ai-keys" | "organization"
  | "statement"   // the statement of the risks of an override act (/god/acts/:actId; revision v0.26.8)
  | "my-account";   // the person's own direction tokens (/account; spec section 13, SPEC v0.27; review of 7977ca3a9, M-2)
/** Each screen of the table in words, as help names it (a screen added to `Screen` must be named here: the type says so). */
export const SCREEN_WORDS: Record<Screen, string> = {
  "sign-in": "Sign in", "my-work": "My work", project: "Project", draft: "Draft", discovery: "Discovery", package: "Package",
  revision: "Revision", submit: "Submit a delivery", delivery: "Delivery", capabilities: "Capabilities and releases", coverage: "Coverage",
  "my-workstation": "My workstation", "my-ai-keys": "My AI keys", organization: "Organization", statement: "Statement of the risks",
  "my-account": "My account",
};
export type Viewer = "anyone" | "member" | "project approver" | "evidence reviewer" | "submitter" | "organization owner" | "approver of the act";
/** Per screen, viewer and state, the one act marked primary; `null` where the viewer has none in that state. */
export type PrimaryRow = { screen: Screen; viewer: Viewer; when: string; action: string | null };
export const PRIMARY_ACTIONS: PrimaryRow[] = [
  { screen: "sign-in", viewer: "anyone", when: "signed out", action: "Sign in" },
  { screen: "my-work", viewer: "member", when: "an item waits in your turn", action: "Open the first item of your turn" },
  { screen: "my-work", viewer: "member", when: "nothing waits", action: null },
  { screen: "project", viewer: "member", when: "the Work tab", action: "Start a draft" },
  { screen: "project", viewer: "member", when: "the People or Records tab", action: null },
  { screen: "draft", viewer: "member", when: "writing", action: "Save the draft" },
  { screen: "draft", viewer: "member", when: "a question is open", action: "Answer the question" },
  { screen: "draft", viewer: "member", when: "the draft has content", action: "Make a package from this draft" },
  { screen: "draft", viewer: "member", when: "your save conflict is open", action: "Continue from current" },
  { screen: "draft", viewer: "member", when: "the Discover tab", action: "Start a discovery" },
  { screen: "discovery", viewer: "member", when: "a question is open", action: "Record answer" },
  // shortcut: an open question and a waiting proposal share the screen, so the proposal item lands behind the answer; upgrade when each queue item opens its own place
  { screen: "discovery", viewer: "member", when: "no question is open, a proposal waits", action: "Apply to draft, else load the newest AI proposal, else discard the first" },
  { screen: "package", viewer: "member", when: "the stage's actor", action: "The next step of the stage, as the list of stages says" },
  { screen: "package", viewer: "member", when: "another person takes the next step", action: null },
  { screen: "package", viewer: "project approver", when: "external work is paused, on the Work tab", action: "Resume external work" },
  { screen: "revision", viewer: "member", when: "draft", action: "Mark ready for plan approval" },
  { screen: "revision", viewer: "member", when: "draft, no contribution declared", action: "Declare the contribution" },
  { screen: "revision", viewer: "member", when: "draft, content missing", action: "Write a new revision" },
  { screen: "revision", viewer: "member", when: "ready, no review recorded on this content", action: "Record the review" },
  { screen: "revision", viewer: "member", when: "ready, or a draft whose readiness checks are overridden, and a blocking finding that you raised is open", action: "Resolve the finding" },
  { screen: "revision", viewer: "project approver", when: "ready, or a draft whose readiness checks are overridden", action: "Approve this plan" },
  { screen: "revision", viewer: "project approver", when: "ready, or a draft whose readiness checks are overridden, and a blocking finding is open", action: "Resolve the finding" },
  // Gate 1 refuses while the approver's own contribution has no review by another member: the screen says so and marks nothing
  { screen: "revision", viewer: "project approver", when: "ready, you contributed and no other member reviewed it", action: null },
  { screen: "revision", viewer: "member", when: "approved (the project approver included)", action: "Export the handoff" },
  { screen: "submit", viewer: "member", when: "always", action: "Submit the delivery" },
  { screen: "delivery", viewer: "evidence reviewer", when: "an assessment or proof is open", action: "Record the next assessment or proof" },
  { screen: "delivery", viewer: "project approver", when: "nothing blocks", action: "Accept this delivery" },
  { screen: "delivery", viewer: "submitter", when: "blocked", action: "Submit a new version" },
  { screen: "delivery", viewer: "member", when: "the approver contributed and no other member reviewed it", action: "Record review" },
  { screen: "capabilities", viewer: "project approver", when: "an overlap is open", action: "Record the reconciliation" },
  { screen: "capabilities", viewer: "organization owner", when: "no overlap is open", action: "Record a release" },
  { screen: "coverage", viewer: "member", when: "always", action: "Record or update a unit" },
  { screen: "my-workstation", viewer: "member", when: "a step is not done", action: "The next step not done" },
  { screen: "my-workstation", viewer: "member", when: "every step is done", action: null },
  // My AI keys (REQ-KEY-03; T-KEYS01-03): the profiles in the order the screen lists them (by name)
  { screen: "my-ai-keys", viewer: "member", when: "an allowed profile has no key", action: "Save a key for the first allowed profile without one" },
  { screen: "my-ai-keys", viewer: "member", when: "every allowed profile has a key", action: null },
  { screen: "organization", viewer: "organization owner", when: "a person waits for admission", action: "Admit the first person waiting" },
  { screen: "organization", viewer: "organization owner", when: "nobody waits", action: null },
  // the override act an item of My work links to (REQ-GOD-09; revision v0.26.8): its approver approves the statement shown
  { screen: "statement", viewer: "approver of the act", when: "the act waits for your approval", action: "Approve this statement and run the act" },
  { screen: "statement", viewer: "approver of the act", when: "the act is decided, or its direction token is not valid", action: null },
  // My account (spec section 13, REQ-GOD-09): the revoke control of the person's first valid direction token
  { screen: "my-account", viewer: "member", when: "one of your direction tokens is valid", action: "Revoke the first valid token" },
  { screen: "my-account", viewer: "member", when: "none of your direction tokens is valid", action: null },
];
/** Acts of a role that no screen marks primary, and that help must name with the role (REQ-DAY-07; review of N2b, L-5): the screen,
 *  the viewer, the act in words, and the words of each control of the act. tests/ui/roles compares the controls with the screens. */
export type OtherAct = { screen: Screen; viewer: Viewer; action: string; controls: string[] };
export const OTHER_ACTS: OtherAct[] = [
  { screen: "organization", viewer: "organization owner", action: "Create a project and choose its approver", controls: ["Create project", "Appoint approver"] },
  { screen: "organization", viewer: "organization owner", action: "Designate the evidence reviewer", controls: ["Designate evidence reviewer"] },
  { screen: "project", viewer: "project approver", action: "Add or remove members and pause AI assistance", controls: ["Add member", "Remove from project", "Pause AI"] },
  { screen: "package", viewer: "project approver", action: "Pause external work", controls: ["Pause external work"] },
];
/** The declared act for this screen, viewer and state, or null; throws when the table declares no such row. */
export function primaryAction(screen: Screen, viewer: Viewer, when: string): string | null {
  const row = PRIMARY_ACTIONS.find((r) => r.screen === screen && r.viewer === viewer && r.when === when);
  if (!row) throw new Error(`no primary action declared for ${screen} / ${viewer} / ${when}`);
  return row.action;
}
