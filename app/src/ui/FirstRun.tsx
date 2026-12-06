import Link from "next/link";
import type { ReactNode } from "react";
import { ROLES, projectRoles, roleDoes, roleSentence, type RoleId } from "@/ui/roles";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { offeredIn } from "@/domain/modules";
import { admissionCount, groupQueue, type QueueItem } from "@/ui/steps";
import { ADMIN_HREF, when } from "@/ui/ItemList";
import { Term } from "@/ui/Term";
import { reviewerNeed } from "@/domain/team";

// The first-run panel of My work (spec REQ-DAY-01; plan §19; T-DAY01-02): per project, the person's roles in words with the
// glossary's sentence, who holds the other roles, and the next step or that nothing waits; for the organization owner the setup
// steps still open, read from org_admin_view; to the holder of the rule-override right what the right is. A project's part is open
// while the person has no recorded action in it (the resume view's `recent`) and collapsed after, never gone. It reads only what
// the page already read and stores nothing, on the server or in the browser.

/** A project of the resume view as the panel reads it (migration 0136). */
export type FirstRunProject = { project_id: string; name: string; is_approver?: boolean; is_evidence_reviewer?: boolean; approver?: string | null;
  evidence_reviewer?: string | null; project_team_case?: string | null; waiting: QueueItem[]; in_progress?: QueueItem[]; recent?: unknown[] };
/** org_admin_view's parts the setup steps read. */
export type SetupView = { pending: Array<{ user_id?: string }>; projects: Array<{ project_id: string; name: string; approver: unknown | null; evidence_reviewer: unknown | null;
  members?: unknown[]; team?: { counted: number; case: string; full_separation_required: boolean; packages: unknown[] } | null }> };

/** The open setup steps of the organization, each from records (REQ-DAY-01): people waiting, no project, a project without an
 *  approver, a project of two or more current members without an evidence reviewer. */
export function setupSteps(v: SetupView, ended: ReadonlyMap<string, string> = new Map()): Array<{ text: string; href: string }> {
  const out: Array<{ text: string; href: string }> = [];
  // a person whose admission ended is not counted as waiting (DB1-9): `ended` holds the admission-ended decisions by user id
  const isEnded = (u: { user_id?: string }) => typeof u.user_id === "string" && ended.has(u.user_id);
  const count = admissionCount(v.pending.filter((u) => !isEnded(u)).length, v.pending.filter(isEnded).length);
  if (count) out.push({ text: count, href: "/admin#admission" });
  if (v.projects.length === 0) out.push({ text: "There is no project yet: create the first one.", href: "/admin?tab=projects" });
  for (const p of v.projects) {
    if (!p.approver) out.push({ text: `${p.name} has no project approver.`, href: "/admin?tab=projects" });
    // REQ-DAY-01's closed list: two or more current members without an evidence reviewer, through the one function that decides
    // whether one is needed (DEC-248 clause 2; W1R-F1, DEC-349); with no statement read, the member count as before
    const need = reviewerNeed(p.team, !!p.evidence_reviewer);
    const count = p.team?.counted ?? p.members?.length ?? 0;
    if (need === "designate" || (need === "unknown" && !p.evidence_reviewer && count >= 2))
      out.push({ text: `${p.name} has ${count} current members and no evidence reviewer.`, href: "/admin?tab=projects" });
  }
  return out;
}

const words = (id: RoleId) => ROLES.find((r) => r.id === id)!.words;

function ProjectPart({ p }: { p: FirstRunProject }) {
  const roles = projectRoles(p);
  const first = groupQueue({ projects: [p], admission: [] }, when)["your turn"][0];
  const one = p.project_team_case === "one";
  return (
    <details open={(p.recent?.length ?? 0) === 0} data-first-run={p.project_id}>
      <summary>{p.name}: you are {roles.map((r) => words(r).toLowerCase()).join(", ")}</summary>
      <ul>{roles.map((r) => <li key={r}><strong><Term offered={OWN_MODULE_SCREEN} term={ROLES.find((x) => x.id === r)!.term}>{words(r)}</Term>.</strong> {roleSentence(r, OWN_MODULE_SCREEN)}</li>)}</ul>
      <p>{p.is_approver ? "You are the project approver." : p.approver ? <><Term offered={OWN_MODULE_SCREEN}>Project approver</Term>: {p.approver}.</> : "No project approver is designated yet."}{" "}
        {one ? "While one person counts, no evidence reviewer is needed, except for a package that still counts more people." : p.is_evidence_reviewer ? "You are the evidence reviewer."
          : p.evidence_reviewer ? <><Term offered={OWN_MODULE_SCREEN}>Evidence reviewer</Term>: {p.evidence_reviewer}.</> : "No evidence reviewer is designated yet."}</p>
      <p>{first ? <>Your next step: {first.href ?? ADMIN_HREF[first.kind] ? <Link href={(first.href ?? ADMIN_HREF[first.kind])!}>{first.sentence}</Link> : first.sentence}</>
        : "Nothing waits on you in this project."}</p>
    </details>
  );
}


/** The panel. `projects` null: the read failed, said as such, never shown as no role; undefined: the projects' module is off, so
 *  their part is left out (T-MOD01-03). `setup` null for a person who is not the organization owner; "failed" when the owner's read
 *  failed. `offered` (the page loader's, REQ-MOD-09): a setup step whose address a module that is off owns is left out, and the
 *  rule-override right's paragraph takes its core-only form while no gate's screen is offered (roleDoes). Left out, the core is
 *  offered and no module's part is, as with no state read (offeredIn; fail closed as FRAME_HIDDEN_UNREAD; review round 10, L1;
 *  round 11, L-a). `ended`: the admission-ended decisions by user id, so the setup step does not count those people as waiting
 *  (DB1-9). */
export function FirstRun({ projects, setup, god, children, offered = (h: string) => offeredIn({}, h), ended }: { projects: FirstRunProject[] | null | undefined; setup: SetupView | "failed" | null; god: boolean; children?: ReactNode;
  offered?: (href: string) => boolean; ended?: ReadonlyMap<string, string> }) {
  const steps = setup && setup !== "failed" ? setupSteps(setup, ended).filter((s) => offered(s.href)) : [];
  return (
    <section className="cs-card app-flat app-panel" aria-labelledby="first-run"><h2 id="first-run">Your roles</h2>
      {projects === undefined ? null : projects === null ? <p>Your roles could not be read just now; try again shortly. This does not mean you hold no role.</p>
        : projects.length === 0 ? <p>You are in no project yet. The organization owner assigns you to one.</p>
        : projects.map((p) => <ProjectPart key={p.project_id} p={p} />)}
      {setup === "failed" ? <p>The organization&apos;s setup steps could not be read just now.</p>
        : setup ? <details open={steps.length > 0} data-first-run="organization"><summary>{words("organization-owner")}: {steps.length === 0 ? "nothing to set up" : `${steps.length} setup ${steps.length === 1 ? "step" : "steps"} open`}</summary>
            <p>{roleSentence("organization-owner", offered)}</p>
            {steps.length === 0 ? <p>Every setup step is done.</p> : <ul>{steps.map((s, i) => <li key={i}><Link href={s.href}>{s.text}</Link></li>)}</ul>}
          </details> : null}
      {children}
      {/* the right in the role's own words (roleDoes): its core-only form while no gate's screen is offered (review round 6, L2) */}
      {god ? <p data-first-run="rule-override"><strong>{words("rule-override")}.</strong> {roleSentence("rule-override", offered)} {roleDoes(ROLES.find((r) => r.id === "rule-override")!, offered)}</p> : null}
    </section>
  );
}
