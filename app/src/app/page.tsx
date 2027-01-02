import Link from "next/link";
import { currentUserId, transitionClient } from "@/db/server";
import { Frame, Gate, Panel } from "@/ui/Shell";
import { PagePerson, PageRead } from "@/ui/announce";
import { admissionEndsNow, FRAME_ENTRIES, moduleStatesNow, offered, resumeViewOf, workstationSelected } from "@/ui/load";
import { PART_OPERATIONS, hiddenAt } from "@/domain/modules";
import { ModuleOffStatement, offScreen } from "@/ui/ModuleOff";
export const dynamic = "force-dynamic";

import { ADMIN_HREF, when, type Item } from "@/ui/ItemList";
import { admissionEnds, markEndedAdmissions } from "@/domain/membership";
import { groupQueue, turnCount, type GroupedItem } from "@/ui/steps";
import { TERMS } from "@/ui/terms";
import { TeamLabel } from "@/ui/TeamLabel";
import { FirstRun, type FirstRunProject, type SetupView } from "@/ui/FirstRun";
import { NoticeSetting } from "@/ui/NoticeSetting";
import { HELP_PART_WORDS, helpShows, listWords } from "@/ui/help";
import { ADMIT_YOURSELF } from "@/ui/notAdmitted";
import { PRIMARY } from "@/ui/primary";

type Resume = { projects: Array<Omit<FirstRunProject, "recent"> & { is_approver: boolean; waiting: Item[]; in_progress?: Item[]; recent: Array<{ operation: string; at: string; href?: string }> }>; admission: Item[] };
// a last action in plain words, never the operation name the records keep (REQ-UI-05, AC-70); an operation not listed reads as a recorded action
const ACTIONS: Record<string, string> = {
  gate1_approve: "approved a plan", gate2_accept: "accepted a delivery", submit_delivery: "submitted a delivery", mark_ready: "marked a plan ready",
  create_draft: "created a draft", save_draft: "saved a draft", create_package: "created a package", create_revision: "made a revision",
  record_review: "recorded a review", record_submission_review: "recorded a delivery review", record_assessment: "recorded an assessment",
  record_proof: "recorded a proof", record_override: "recorded a rule override", record_handoff: "exported a handoff",
  record_projection: "made a toolkit export", record_release: "recorded a release",
};
const actionPhrase = (op: string) => ACTIONS[op] ?? "recorded an action";

/** The count line of "Your turn" (pr566 review L5). */
const waitingWords = (n: number) => (n === 1 ? "1 item waits on you." : `${n} items wait on you.`);

export default async function Home({ searchParams }: { searchParams?: Promise<{ signin?: string | string[]; signout?: string | string[] }> }) {
  const moduleOff = await offScreen("/"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const actorId = await currentUserId();
  if (!actorId) {
    const { signin, signout } = (await searchParams) ?? {};
    return <Gate state="signed-out" signin={typeof signin === "string" ? signin : undefined} signout={typeof signout === "string" ? signout : undefined} />;
  }
  // what a module that is off does not offer here (REQ-MOD-04, REQ-MOD-09, AC-85): its frame entries, its projects and their
  // queue items, its notice setting; the module-off statement says why (T-MOD01-03)
  // of a module that is off nothing is read either (review round 2, L3); the states are read once for the page (L4)
  const states = await moduleStatesNow(); const ok = await offered(states);
  const projectsOff = hiddenAt(states, "/projects/[projectId]");   // off, not entitled or unread: the statement says which (review round 3, L-E)
  const db = transitionClient();
  const { data, error } = projectsOff ? { data: [], error: null } : await db.rpc("my_projects", { p_actor: actorId });
  if (error) console.error("home: my_projects failed:", error.message);
  const projects = (data ?? []) as Array<{ project_id: string; name: string; is_approver: boolean }>;
  const { data: me, error: meError } = await db.from("users").select("email, admitted_at").eq("id", actorId).maybeSingle();
  if (meError) console.error("home: user read failed:", meError.message);   // unknown, not "not admitted" (as on devices; REC-AUDIT-005 ui-server-1#3)
  const { data: isS } = await db.rpc("is_org_admin", { p_user: actorId });
  const { data: keys } = await db.rpc("member_keys_offered", {});   // the frame's My AI keys link (REQ-UI-03 (1); T-KEYS01-03)
  const workstation = ok("/devices") && await workstationSelected(actorId);   // My workstation up front once a workstation profile is selected (REQ-DAY-02)
  const notAdmitted = !meError && !!me && !me.admitted_at;
  // waiting or ended (DB1-9): the admission-ended decisions tell them apart, and S's queue names an ended admission as ended. The
  // person whose admission ended sees the waiting statement, as REQ-KEY-09 says.
  const ends = isS === true ? await admissionEndsNow() : null;
  // Resume view (REQ-J01-04, AC-36): derived from records this user may read; it changes nothing.
  const { data: rv, error: rvError } = await resumeViewOf(actorId);   // the one read, shared with the title (review M-3)
  if (rvError) console.error("home: resume_view failed:", rvError.message);
  const read = (rv ?? { projects: [], admission: [] }) as Resume;
  const admission = markEndedAdmissions(read.admission ?? [], ends);
  const resume: Resume = projectsOff ? { projects: [], admission } : { ...read, admission };
  // the frame's count (REQ-DAY-04; T-DAY01-04): from this page's own read, no second call; 0 and no refresh for a person not yet
  // admitted; "not known" when the queue could not be read
  const frame = <Frame person={actorId} account={(me?.email as string | undefined) ?? "Your account"} owner={isS === true} keys={keys === true} workstation={workstation}
    count={notAdmitted ? 0 : rvError ? null : turnCount(resume)} admitted={!notAdmitted} hidden={FRAME_ENTRIES.filter((h) => !ok(h))} />;
  // signed in but not admitted (REQ-J01-07 (2)): one statement in place of the work queue, no project list; every refusal elsewhere
  // is unchanged. Unknown (a failed read) is not "not admitted": the queue is shown as before.
  // what help explains, named from the parts help shows under the same states (helpShows, the one decider; review round 5, Low-2)
  const helpParts = helpShows(states).parts;
  const helpSays = helpParts.length === 0 ? null : <> <Link href="/help">Help</Link> explains {listWords(helpParts.map((p) => HELP_PART_WORDS[p].short))}.</>;
  if (notAdmitted) return (<PagePerson key={actorId} id={actorId}>{frame}
    <main id="main" tabIndex={-1}>
      <h1>My work</h1>
      {/* the owner whose admission ended waits for nobody else: the Organization screen stays open to them (REQ-J01-07 (2)) */}
      <p data-purpose role="status">Your account waits for admission by the organization owner{isS === true
        ? <>, and you are the organization owner. {ADMIT_YOURSELF}</> : null}. Nothing else is needed from you; your work appears here once you are admitted.{helpSays}</p>
    </main></PagePerson>
  );
  // My work (REQ-J01-06, T-UX01-04): every item of the home view in three groups, one sentence each (composed in @/ui/steps from the
  // view's values), each linking to its record; the first item of "your turn" is the primary action. Nothing here writes.
  const groups = groupQueue(resume, when);
  // the first-run panel (REQ-DAY-01; T-DAY01-02): the owner's setup steps from org_admin_view, the rule-override right from the
  // holders' record; a failed read is said in the panel, never shown as no role or no step
  const setupRead = isS === true ? await db.rpc("org_admin_view", { p_actor: actorId }) : null;
  if (setupRead?.error) console.error("home: org_admin_view failed:", setupRead.error.message);
  const setup: SetupView | "failed" | null = setupRead ? (setupRead.error ? "failed" : setupRead.data as SetupView) : null;
  const { data: god } = await db.rpc("is_current_god", { p_user: actorId });
  // the person's own email notices (REQ-DAY-05, 0137); a failed read leaves the panel out
  const notices = ok(PART_OPERATIONS.noticeSetting) ? (await db.rpc("notice_setting_view", { p_actor: actorId })).data as { email_on: boolean; mail_verified: boolean } | null : null;
  const first = groups["your turn"][0];
  const recentOf = new Map(resume.projects.map((p) => [p.project_id, p.recent]));
  // the person's projects: their project list, and any project the queue names that the list did not return (one read may fail)
  const listed = [...projects, ...resume.projects.filter((r) => !projects.some((p) => p.project_id === r.project_id))];
  const list = (items: GroupedItem[], primary = false) => <ul className="app-queue">{items.filter((w) => { const h = w.href ?? ADMIN_HREF[w.kind]; return !h || ok(h); }).map((w, i) => { const href = w.href ?? ADMIN_HREF[w.kind];
    // a decide or accept item shows the case its gate will apply, in the label's words (REQ-TEAM-06)
    // the primary item's sentence is plain text: its button is the one link to the place (ux01-04 review, no repeated link)
    const lead = primary && i === 0 && href;
    return <li key={i}>{href && !lead ? <Link href={href}>{w.sentence}</Link> : w.sentence}<TeamLabel pending={w.team_case} />{w.building ? <> <small>{w.building}</small></> : null}
      {primary && i === 0 && href ? <> <Link href={href} {...PRIMARY}>{w.act}</Link></> : null}</li>; })}</ul>;
  // a new read id for each server read of the page: the default version of each action's intent (T-STATE02-02 review M-1)
  return (<PagePerson key={actorId} id={actorId}><PageRead id={crypto.randomUUID()}>{frame}
    <main id="main" tabIndex={-1}>
      <h1>My work</h1>
      <p data-purpose>{TERMS.find((t) => t.term === "My work")?.explain}</p>
      {projectsOff && <ModuleOffStatement hidden={projectsOff} />}
      <FirstRun projects={projectsOff ? undefined : rvError ? null : resume.projects} setup={setup} god={god === true} offered={ok} ended={admissionEnds(ends ?? [], "subject_user")}>
        {notices && <NoticeSetting on={notices.email_on} verified={notices.mail_verified} />}
      </FirstRun>
      {rvError ? <p>Your work queue is unavailable right now{error || projectsOff ? "" : "; your projects are listed below"}.</p>
        : !first && groups["in progress"].length === 0 ? <p>Nothing waits on you and nothing is in progress.{projectsOff ? "" : " Your projects are listed below."}</p>
        : <>
            {/* how many items wait on the person, as the old panel title said (pr566 review L5, ux01-04 review) */}
            <Panel title="Your turn">{first ? <><p>{waitingWords(groups["your turn"].length)}</p>{list(groups["your turn"], true)}</> : <p>Nothing waits on you.</p>}</Panel>
            <Panel title="In progress">{groups["in progress"].length ? list(groups["in progress"]) : <p>No approved work waits for a delivery.</p>}</Panel>
          </>}
      {!rvError && groups["for your information"].length > 0 && <Panel title="For your information">{list(groups["for your information"])}</Panel>}
      {!projectsOff && <Panel title="Your projects">
        <p>Only the projects you are assigned to are listed.{error && listed.length > 0 ? " Your project list could not be read just now, so these come from your work queue." : ""}</p>
        {/* a failed read is said, never shown as no projects (REC-AUDIT-005 ui-server-1#5) */}
        {error && listed.length === 0 ? <p>Your projects are unavailable right now; try again shortly.</p> : listed.length === 0 ? <p>No projects assigned. The approver of a project adds you as a member; then the project shows here.</p>
          : <ul>{listed.map((p) => { const recent = recentOf.get(p.project_id) ?? [];
            return <li key={p.project_id}><Link href={`/projects/${p.project_id}`}>{p.name}</Link>{p.is_approver ? ", where you are the project approver" : ""}
              {/* each last action links to its record (REQ-J01-05, AC-47) */}
              {recent.length > 0 && <div><small>Your last actions: {recent.map((r, k) => { const t = `${actionPhrase(r.operation)} (${when(r.at)})`;
                return <span key={k}>{k > 0 ? " · " : ""}{r.href ? <Link href={r.href}>{t}</Link> : t}</span>; })}</small></div>}</li>; })}</ul>}
      </Panel>}
    </main></PageRead></PagePerson>
  );
}
