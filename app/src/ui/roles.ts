// The roles and what each sees up front (spec REQ-DAY-01, REQ-DAY-02; plan §19 "Declared once"; DEC-248: declared once, beside the
// glossary). The first-run panel, help's roles part, the example and the collapse by role read this file only; tests/ui/roles
// compares each screen's up-front tabs with ROLE_LAYOUT. Nothing here reads or writes a record.
import { OTHER_ACTS, PRIMARY_ACTIONS, SCREEN_WORDS, STAGES, type OtherAct, type PrimaryRow, type Screen } from "@/ui/steps";
import { NOTHING_OFFERED, TERMS, explainOf } from "@/ui/terms";

export type RoleId = "member" | "project-approver" | "evidence-reviewer" | "approver-work-reviewer" | "organization-owner" | "rule-override";
/** A screen or the frame whose entries (tabs, sections, links) the collapse arranges. */
export type LayoutScreen = "frame" | "project" | "draft" | "package" | "delivery" | "organization";

/** A gate's screen (the revision's, where plan approval is decided; the delivery's is SDD's too): the rule-override right's full
 *  form names a gate's screen, so it holds only while that screen is offered (review round 3, L-C); help and My work both take the
 *  role's words through roleDoes (review round 6, L2). */
export const GATE_SCREEN = "/projects/[projectId]/packages/[packageId]/revisions/[revisionId]";

export type Role = {
  id: RoleId;
  /** The role in words, as a screen names it (REQ-UI-05 (1): never by its letter). */
  words: string;
  /** The glossary term whose sentence explains the role (REQ-DAY-01: one sentence taken from the glossary). */
  term: string;
  /** What the role does and on which screens, for help's roles part (REQ-DAY-07): built from the rows of the primary-action table,
   *  of the stages and of the other acts (steps.ts) for the role (actsOf), so help cannot say what the screens do not. The rule-override right has no row: its words are the ones
   *  that My work's first-run panel shows (ui/FirstRun.tsx). */
  does: string;
  /** The role while what `does` names is not offered (review round 2, L1): `does` and the up-front layout of ROLE_LAYOUT hold while
   *  the address `unless` is offered, these otherwise. Chosen from the server's module states by the caller, never by the role. */
  alone?: { does: string; layout: Partial<Record<LayoutScreen, string[]>>; unless: string };
};

/** The acts of the viewers, by screen: the main acts in the table's order, then the other acts. The package's row only names the
 *  stages, so its acts are the ones of the stages whose actor is a viewer. "On Revision: Approve this plan. On Delivery: ...". */
const actsOf = (...viewers: string[]) => actsIn((r) => viewers.includes(r.viewer), (a) => viewers.includes(a.viewer),
  Object.values(STAGES).flatMap((s) => (s.action && s.actor && viewers.includes(s.actor) ? [s.action] : [])));
function actsIn(rows: (r: PrimaryRow) => boolean, others: (a: OtherAct) => boolean = () => false, stageActs: string[] = []): string {
  const by = new Map<Screen, string[]>();
  const add = (s: Screen, ...acts: string[]) => { if (acts.length) by.set(s, [...(by.get(s) ?? []), ...acts]); };
  for (const r of PRIMARY_ACTIONS) if (r.action && r.screen !== "package" && rows(r)) add(r.screen, r.action);
  add("package", ...stageActs);
  for (const a of OTHER_ACTS) if (others(a)) add(a.screen, a.action);
  return [...by].map(([s, acts]) => `On ${SCREEN_WORDS[s]}: ${acts.join("; ")}.`).join(" ");
}

export const ROLES: Role[] = [
  { id: "member", words: "Member", term: "Member", does: actsOf("member", "submitter") },
  { id: "project-approver", words: "Project approver", term: "Project approver", does: actsOf("project approver") },
  { id: "evidence-reviewer", words: "Evidence reviewer", term: "Evidence reviewer", does: actsOf("evidence reviewer") },
  { id: "approver-work-reviewer", words: "Reviewer of the approver's work", term: "Reviewer of the approver's work",
    does: actsIn((r) => r.viewer === "member" && /review recorded|member reviewed/.test(r.when)) },
  { id: "organization-owner", words: "Organization owner", term: "Organization owner", does: actsOf("organization owner"),
    // the core-only form, while the Projects tab (SDD's) is not offered (T-MOD01-03, review round 2, L1)
    alone: { does: "Admits people and ends their admission, keeps the AI and maintenance settings, and switches modules on or off, on Organization.",
      layout: { frame: ["My work"], organization: ["People", "Modules"] }, unless: "/admin?tab=projects" } },
  { id: "rule-override", words: "Holder of the rule-override right", term: "Rule override", does: "May record a rule override; its control stays in the detail of a screen where a gate is blocked.",
    // the core-only form, while no gate's screen is offered: GOD is the core's, so the role stays in help's roles part with SDD
    // off (REQ-MOD-02, REQ-MOD-05; review round 5, Low-3); it names no screen of a module that is off, and does not say the right
    // waits for a module, since a GOD act may set a module's refusal aside (REQ-MOD-04, SDD-GOD-02; review round 6, M1)
    alone: { does: "Holds the right to record a rule override where a rule blocks an act.",
      layout: {}, unless: GATE_SCREEN } },
];

/** `offered` below is the page loader's (read from the server's module states, REQ-MOD-09); left out, nothing is offered (fail
 *  closed; T-MOD01-08 audit, L-6). */
type Offered = (href: string) => boolean;
const none: Offered = NOTHING_OFFERED;
/** The layout's default (layoutOf, arrange): it orders what a screen already shows, up front or behind "More", and shows or hides
 *  nothing, so its default keeps the full layout. */
const all: Offered = () => true;
const alone = (r: Role, offered: Offered) => r.alone && !offered(r.alone.unless) ? r.alone : null;
/** Whether a role is in its core-only form: it has one, and what its full one names is not offered. Help's roles part, the core's,
 *  describes such a role even while its glossary term, a module's, is not listed (review round 4, M-1). */
export const coreOnly = (r: Role, offered: Offered = none): boolean => alone(r, offered) !== null;
const role = (id: RoleId) => ROLES.find((x) => x.id === id)!;

/** The sentence of a role, taken from the glossary (throws when the glossary lacks the term: a test holds them together). It takes
 *  the role or its id, so help's roles part, which passes the role itself, needs no other edit for a role added to the declaration. */
export function roleSentence(id: RoleId | Role, offered: Offered = none): string {
  const r = typeof id === "string" ? role(id) : id;
  const t = TERMS.find((x) => x.term === r.term);
  if (!t) throw new Error(`role ${r.id}: no glossary term ${r.term}`);
  return explainOf(t, offered);
}
/** What a role does, for help's roles part: its core-only form while what the full one names is not offered. It takes the role
 *  itself, so a role added to the declaration needs no other edit. */
export const roleDoes = (r: Role, offered: Offered = none): string => alone(r, offered)?.does ?? r.does;

/** The entries of each screen, in the screen's own order (each a tab or a section the screen shows). */
export const LAYOUT_ENTRIES: Record<LayoutScreen, string[]> = {
  frame: ["My work", "My workstation"],
  project: ["Work", "Capabilities and releases", "Coverage", "People and settings", "Records"],
  draft: ["Write", "Discover"],
  package: ["Plan", "Work", "Deliveries", "History"],
  // the delivery screen keeps every part up front for every role; the order changes: the assessments first for whoever records them.
  // The revision screen, its decision and the delivery's decision and independent-review form stay as they are for every role.
  delivery: ["Delivery", "Assessments"],
  organization: ["People", "Projects", "AI", "Maintenance", "Modules"],   // Modules after Maintenance (REQ-MOD-03)
};

/** Each screen of the layout in words, as help names it. */
export const LAYOUT_WORDS: Record<LayoutScreen, string> = {
  frame: "The frame", project: "Project", draft: "Draft", package: "Package", delivery: "Delivery", organization: "Organization",
};

/** Conditions under which an entry a role keeps behind "More" comes up front (REQ-DAY-02's "when" and "until" clauses). */
export type LayoutFacts = {
  /** AI is on for the draft's project (Discover up front). */
  ai?: boolean;
  /** A workstation profile is selected in one of the person's projects (My workstation up front). */
  workstation?: boolean;
  /** A profile exists in the organization (AI up front). */
  profile?: boolean;
  /** A maintenance item exists: recovery mode on, a recovery import, a pending owner recovery (Maintenance up front). */
  maintenance?: boolean;
};
const CONDITIONAL: Partial<Record<LayoutScreen, Record<string, keyof LayoutFacts>>> = {
  frame: { "My workstation": "workstation" },
  draft: { Discover: "ai" },
  organization: { AI: "profile", Maintenance: "maintenance" },
};

/** The table of REQ-DAY-02: per role, the entries of each screen shown up front; every other entry of the screen is behind "More".
 *  A role absent from a screen leaves that screen to the other roles (a screen none of the viewer's roles lists shows all). The
 *  first-session walks may move an entry; the table is then changed here, never per screen. */
const MEMBER: Partial<Record<LayoutScreen, string[]>> = {
  frame: ["My work"], project: ["Work"], draft: ["Write"], package: ["Plan", "Work", "Deliveries"], delivery: ["Delivery", "Assessments"],
};
export const ROLE_LAYOUT: Record<RoleId, Partial<Record<LayoutScreen, string[]>>> = {
  member: MEMBER,
  "project-approver": { ...MEMBER, project: ["Work", "People and settings"] },
  // the assessments first on a delivery
  "evidence-reviewer": { ...MEMBER, delivery: ["Assessments", "Delivery"] },
  "approver-work-reviewer": MEMBER,
  "organization-owner": { frame: ["My work"], organization: ["People", "Projects"] },
  // unchanged: the override control stays where it is today, in the detail where a gate is blocked
  "rule-override": {},
};
/** A role's row of ROLE_LAYOUT (none for a role the table does not list), or its core-only layout while what the full one names is
 *  not offered. */
export const layoutOf = (r: Role, offered: Offered = all): Partial<Record<LayoutScreen, string[]>> => alone(r, offered)?.layout ?? ROLE_LAYOUT[r.id] ?? {};
/** The approver of a one-person project (REQ-TEAM-01) also sees the assessments first on a delivery; the independent-review form
 *  before each gate is already up front on the revision and the delivery while the case is one person. */
export const ONE_PERSON_APPROVER: Partial<Record<LayoutScreen, string[]>> = { delivery: ["Assessments", "Delivery"] };

/** What a viewer holding these roles sees up front on a screen, in the order given (a role listing an entry first puts it first),
 *  and what is behind "More": the union of the roles' up-front entries, plus the conditional entries whose fact holds. */
export function arrange(screen: LayoutScreen, roles: RoleId[], facts: LayoutFacts = {}, oneProjectApprover = false, offered: Offered = all): { upFront: string[]; more: string[] } {
  const entries = LAYOUT_ENTRIES[screen];
  const lists = roles.map((r) => layoutOf(role(r), offered)[screen]).filter((x): x is string[] => !!x);
  if (oneProjectApprover && ONE_PERSON_APPROVER[screen]) lists.unshift(ONE_PERSON_APPROVER[screen]!);
  if (lists.length === 0) return { upFront: [...entries], more: [] };
  const up: string[] = [];
  for (const l of lists) for (const e of l) if (!up.includes(e)) up.push(e);
  for (const [entry, fact] of Object.entries(CONDITIONAL[screen] ?? {})) if (facts[fact] && !up.includes(entry)) up.push(entry);
  // an entry a role lists first, ahead of the screen's own first entry, leads (the assessments first); the rest keep the screen's order
  const leads = [...new Set(lists.map((l) => l[0]).filter((e) => e !== entries[0]))];
  const ordered = [...leads, ...entries.filter((e) => up.includes(e) && !leads.includes(e))];
  return { upFront: ordered.filter((e) => entries.includes(e)), more: entries.filter((e) => !up.includes(e)) };
}

/** The roles a person holds in one project, from the resume view's project (REQ-DAY-01). The reviewer of the approver's work is a
 *  member other than the approver on a project of two or more counted people that has an approver (spec §2 RV, REQ-TEAM-01). */
export function projectRoles(p: { is_approver?: boolean; is_evidence_reviewer?: boolean; approver?: string | null; project_team_case?: string | null }): RoleId[] {
  const out: RoleId[] = ["member"];
  if (p.is_approver) out.push("project-approver");
  if (p.is_evidence_reviewer) out.push("evidence-reviewer");
  if (!p.is_approver && p.approver && p.project_team_case && p.project_team_case !== "one") out.push("approver-work-reviewer");
  return out;
}
