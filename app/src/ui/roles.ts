// The roles and what each sees up front (spec REQ-DAY-01, REQ-DAY-02; plan §19 "Declared once"; DEC-248: declared once, beside the
// glossary). The first-run panel, help's roles part, the example and the collapse by role read this file only; tests/ui/roles
// compares each screen's up-front tabs with ROLE_LAYOUT. Nothing here reads or writes a record.
import { TERMS } from "@/ui/terms";

export type RoleId = "member" | "project-approver" | "evidence-reviewer" | "approver-work-reviewer" | "organization-owner" | "rule-override";
/** A screen or the frame whose entries (tabs, sections, links) the collapse arranges. */
export type LayoutScreen = "frame" | "project" | "draft" | "package" | "delivery" | "organization";

export type Role = {
  id: RoleId;
  /** The role in words, as a screen names it (REQ-UI-05 (1): never by its letter). */
  words: string;
  /** The glossary term whose sentence explains the role (REQ-DAY-01: one sentence taken from the glossary). */
  term: string;
  /** What the role does and on which screens, for help's roles part (REQ-DAY-07). */
  does: string;
};

export const ROLES: Role[] = [
  { id: "member", words: "Member", term: "Member", does: "Writes drafts, plans and deliveries on My work, the project's Work tab, the draft, the package, the revision and the delivery." },
  { id: "project-approver", words: "Project approver", term: "Project approver", does: "Decides on plans on the revision and on deliveries on the delivery, and keeps the project's People and settings." },
  { id: "evidence-reviewer", words: "Evidence reviewer", term: "Evidence reviewer", does: "Assesses each delivery's evidence on the delivery, criterion by criterion, before it can be accepted." },
  { id: "approver-work-reviewer", words: "Reviewer of the approver's work", term: "Reviewer of the approver's work", does: "Reviews, on the revision or the delivery, what the project approver contributed, before the approver may decide on it." },
  { id: "organization-owner", words: "Organization owner", term: "Organization owner", does: "Admits people, creates projects and names their approvers and evidence reviewers on Organization." },
  { id: "rule-override", words: "Holder of the rule-override right", term: "Rule override", does: "May record a rule override; its control stays in the detail of a screen where a gate is blocked." },
];

/** The sentence of a role, taken from the glossary (throws when the glossary lacks the term: a test holds them together). */
export function roleSentence(id: RoleId): string {
  const r = ROLES.find((x) => x.id === id)!;
  const t = TERMS.find((x) => x.term === r.term);
  if (!t) throw new Error(`role ${id}: no glossary term ${r.term}`);
  return t.explain;
}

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
/** The approver of a one-person project (REQ-TEAM-01) also sees the assessments first on a delivery; the independent-review form
 *  before each gate is already up front on the revision and the delivery while the case is one person. */
export const ONE_PERSON_APPROVER: Partial<Record<LayoutScreen, string[]>> = { delivery: ["Assessments", "Delivery"] };

/** What a viewer holding these roles sees up front on a screen, in the order given (a role listing an entry first puts it first),
 *  and what is behind "More": the union of the roles' up-front entries, plus the conditional entries whose fact holds. */
export function arrange(screen: LayoutScreen, roles: RoleId[], facts: LayoutFacts = {}, oneProjectApprover = false): { upFront: string[]; more: string[] } {
  const all = LAYOUT_ENTRIES[screen];
  const lists = roles.map((r) => ROLE_LAYOUT[r][screen]).filter((x): x is string[] => !!x);
  if (oneProjectApprover && ONE_PERSON_APPROVER[screen]) lists.unshift(ONE_PERSON_APPROVER[screen]!);
  if (lists.length === 0) return { upFront: [...all], more: [] };
  const up: string[] = [];
  for (const l of lists) for (const e of l) if (!up.includes(e)) up.push(e);
  for (const [entry, fact] of Object.entries(CONDITIONAL[screen] ?? {})) if (facts[fact] && !up.includes(entry)) up.push(entry);
  // an entry a role lists first, ahead of the screen's own first entry, leads (the assessments first); the rest keep the screen's order
  const leads = [...new Set(lists.map((l) => l[0]).filter((e) => e !== all[0]))];
  const ordered = [...leads, ...all.filter((e) => up.includes(e) && !leads.includes(e))];
  return { upFront: ordered.filter((e) => all.includes(e)), more: all.filter((e) => !up.includes(e)) };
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
