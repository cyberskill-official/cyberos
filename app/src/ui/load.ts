// Server-side page loaders: identity from the session cookie, reads through the view functions (per-call checks).
import { cache } from "react";
import { currentUserId, transitionClient } from "@/db/server";
import { leadingErrTag } from "@/domain/errors";
import { readAdmissionEnds } from "@/domain/membership";
import { remoteMcpStateOrNull } from "@/domain/remoteMcp";
import { MODULES, PART_OPERATIONS, hiddenWhy, moduleOf, offeredIn, screenStates, switchableIds, type Hidden, type ModuleStates } from "@/domain/modules";
import { projectRoles, type RoleId } from "@/ui/roles";
import { turnCount, type QueueView } from "@/ui/steps";
import { discoveryAiState } from "@/ui/outcomes";
export type Loaded<T> = { actorId: string; data: T } | { actorId: null } | { actorId: string; error: "FORBIDDEN" | "NOT_FOUND" | "ERROR" };

// ---- the module gate of the page loader (T-MOD01-03; spec REQ-MOD-04, REQ-MOD-09, AC-MOD-03, AC-85; ADR-014 point 3) ----
/** Each switchable module's state for this request, read once (screenStates: module_state, the one state function, and the reason
 *  when the module is not entitled; DEC-248 clause 2). A
 *  module whose read failed is null, which every screen treats as off (shownState, the one fallback; review round 2, L4). A page
 *  reads it once and passes it to everything it renders (offered, frameData, its own parts). */
export const moduleStatesNow = cache(async (): Promise<ModuleStates> => screenStates(transitionClient(), switchableIds(MODULES)));
/** Whether a link is offered on this request's screens: false for a screen, tab or operation of a module that is off, or whose
 *  state could not be read (offeredIn). The frame, My work, help and the Organization screen filter their links and entries through
 *  it. `states`: the states the page already read. */
export async function offered(states?: ModuleStates): Promise<(href: string) => boolean> {
  const s = states ?? await moduleStatesNow();
  return (href: string) => offeredIn(s, href);
}
// hiddenWhy lives with the declaration (@/domain/modules), so help's one decider (helpShows) can use it without the server's reads
export { hiddenWhy, type Hidden } from "@/domain/modules";
/** The page loader's gate, every page's first step (`offScreen` in @/ui/ModuleOff renders it): for a signed-in person on a
 *  screen of a switchable module that is off, not entitled, or whose state could not be read, that module and which; null otherwise, so a
 *  signed-out person still gets the sign-in screen (the gate comes after sign-in and before any other read). Either way the screen
 *  reads nothing of the module; it shows the statement of that state (ModuleOffStatement; review round 3, L-E). */
export async function screenOff(screen: string): Promise<Hidden | null> {
  const m = moduleOf(screen, ["screens"]);
  if (!m || !m.switchable) return null;   // the core's screens are never guarded (ADR-014 point 6)
  if (!(await currentUserId())) return null;
  return hiddenWhy(await moduleStatesNow(), m);
}
// the frame's entries that belong to a module are declared with the frame (Shell); re-exported for the screens that build one
import { FRAME_ENTRIES } from "@/ui/Shell";
export { FRAME_ENTRIES };
/** `states`: the states the screen already read, so the frame does not read them again. */
export async function frameHidden(states?: ModuleStates): Promise<string[]> {
  const ok = await offered(states);
  return FRAME_ENTRIES.filter((h) => !ok(h));
}
export async function loadView<T>(fn: string, args: Record<string, unknown>): Promise<Loaded<T>> {
  const actorId = await currentUserId();
  if (!actorId) return { actorId: null };
  const { data, error } = await transitionClient().rpc(fn, { ...args, p_actor: actorId });
  // a malformed id (the uuid cast fails) names nothing: 404 like a missing one, not a failed read (REC-AUDIT-005 ui-server-1#2)
  // Only the ERR_ tag at the start of the message decides the kind. A tag that the message echoes is text. The cast's own message
  // also counts only at the start (god02-errors-includes).
  if (error) {
    const tag = leadingErrTag(error.message)?.tag;
    const badId = !tag && (error.message ?? "").startsWith("invalid input syntax for type uuid");
    return { actorId, error: tag === "FORBIDDEN" ? "FORBIDDEN" : tag === "NOT_FOUND" || badId ? "NOT_FOUND" : "ERROR" };
  }
  return { actorId, data: data as T };
}

/** The names a trail shows (REQ-UI-03 (1); T-UX01-03): the project's name, read only when the person is a current member of it
 *  (is_current_member, as every view function checks), and a package's title from its view. A failed or refused read gives a
 *  plain fallback, never an identifier. */
export async function trailNames(projectId: string, packageId?: string): Promise<{ project: string; pkg: string }> {
  const actorId = await currentUserId();
  const db = transitionClient();
  const { data: member } = actorId ? await db.rpc("is_current_member", { p_project: projectId, p_user: actorId }) : { data: false };
  const { data: p } = member === true ? await db.from("projects").select("name").eq("id", projectId).maybeSingle() : { data: null };
  const project = (p?.name as string | undefined) ?? "This project";
  if (!packageId) return { project, pkg: "" };
  const pv = await loadView<{ package: { title: string } }>("package_view", { p_package: packageId });
  return { project, pkg: "data" in pv ? pv.data.package.title : "This package" };
}

/** What the frame shows (REQ-UI-03 (1); T-UX01-03): the signed-in account, whether to link Organization and whether to link My
 *  AI keys (member_keys_offered: an enabled profile allows member keys; REQ-KEY-03, T-KEYS01-03). A failed read names the account
 *  plainly ("Your account"), never by its id, and links neither; each page still checks its own reads. */
/** The count of the items that wait for the caller (REQ-DAY-04; ADR-012 point 1). It only reads.
 *  A number: turnCount over the resume view of an admitted person or of a current agent account (REQ-CH-03; audit CH-4). The functions
 *  is_admitted and agent_account_current tell who that is, as they do for the members of a project.
 *  0: the caller is neither of the two, so the caller has no queue.
 *  null: a read failed. The frame shows "not known", never zero. */
/** The person's resume view, read once per request: My work, the frame's count and the title share it (plan §19: My work makes no
 *  second call; review M-3). */
export const resumeViewOf = cache(async (actorId: string) => {
  const { data, error } = await transitionClient().rpc("resume_view", { p_actor: actorId });
  return { data, error };
});
export const turnCountOf = cache(async (actorId: string): Promise<number | null> => {
  const db = transitionClient();
  const [person, agent] = await Promise.all([db.rpc("is_admitted", { p_user: actorId }), db.rpc("agent_account_current", { p_user: actorId })]);
  // a right that is not read is "not known", never zero
  if (person.error || agent.error || typeof person.data !== "boolean" || typeof agent.data !== "boolean") {
    console.error("count: the caller's rights could not be read:", person.error?.message ?? agent.error?.message ?? "no answer"); return null;
  }
  if (!person.data && !agent.data) return 0;
  const { data, error } = await resumeViewOf(actorId);
  if (error || !data) { if (error) console.error("count: resume_view failed:", error.message); return null; }
  return turnCount(data as QueueView);
});   // one read per request: the frame and the title share it

/** `states`: the states the page already read (moduleStatesNow), so the frame reads them no second time. A frame entry of a module
 *  that is off is neither shown nor read for: the count (the resume view) and whether a workstation is selected (memberships) are
 *  read only while their entries are offered (review round 2, L3). */
export async function frameData(states?: ModuleStates): Promise<{ person?: string; account: string; owner: boolean; keys: boolean; workstation: boolean; count: number | null; admitted: boolean; hidden: string[] }> {
  const actorId = await currentUserId();
  if (!actorId) return { account: "", owner: false, keys: false, workstation: true, count: 0, admitted: false, hidden: [] };
  const db = transitionClient();
  const ok = await offered(states);
  const hidden = FRAME_ENTRIES.filter((h) => !ok(h));
  const [{ data: me, error: meError }, { data: owner, error: ownerError }, { data: keys, error: keysError }, workstation, count] = await Promise.all([
    db.from("users").select("email, admitted_at").eq("id", actorId).maybeSingle(), db.rpc("is_org_admin", { p_user: actorId }), db.rpc("member_keys_offered", {}),
    ok("/devices") ? workstationSelected(actorId) : false, ok(PART_OPERATIONS.turnCount) ? turnCountOf(actorId) : null]);
  if (meError || ownerError || keysError) console.error("frame: read failed:", meError?.message ?? ownerError?.message ?? keysError?.message);
  // admitted unknown (a failed read) keeps the refresh on: the route answers 0 for a person not admitted anyway
  return { person: actorId, account: (me?.email as string | undefined) ?? "Your account", owner: owner === true, keys: keys === true, workstation, count, admitted: meError || !me ? true : !!me.admitted_at, hidden };
}

/** The viewer's roles in a project, for the collapse by role (REQ-DAY-02; T-DAY01-03): member, plus project approver and evidence
 *  reviewer as the records say, and whether the viewer is the approver of a one-person project (REQ-TEAM-01). A failed read gives no
 *  roles, which shows every entry up front: the collapse never hides on a guess. It decides nothing; each act checks its own rule. */
export async function viewerRoles(projectId: string): Promise<{ roles: RoleId[]; one: boolean }> {
  const actorId = await currentUserId();
  if (!actorId) return { roles: [], one: false };
  const db = transitionClient();
  const [a, e, c] = await Promise.all([db.rpc("is_current_approver", { p_project: projectId, p_user: actorId }),
    db.rpc("is_current_evidence_reviewer", { p_project: projectId, p_user: actorId }), db.rpc("project_team_case", { p_project: projectId })]);
  if (a.error || e.error || c.error) { console.error("collapse: role read failed:", (a.error ?? e.error ?? c.error)!.message); return { roles: [], one: false }; }
  return { roles: projectRoles({ is_approver: a.data === true, is_evidence_reviewer: e.data === true }), one: a.data === true && (c.data as { case?: string } | null)?.case === "one" };
}

/** Whether a workstation profile (route class local) is selected in one of the person's current projects: My workstation is then up
 *  front in the frame (REQ-DAY-02). This read opens on a failure, by design (spec REQ-UI-03 (8), AC-104): a failed read counts as
 *  selected, so the link stays up front and not behind "More". A step that the server then refuses is better than a step that the
 *  person has and does not see. The module state is the other way: a failed read of it reads as off (shownState).
 *  tests/ui/load.test.ts pins both. */
export async function workstationSelected(actorId: string): Promise<boolean> {
  try { return await selectedIn(actorId); } catch { return true; }
}
async function selectedIn(actorId: string): Promise<boolean> {
  const db = transitionClient();
  const { data: ms, error } = await db.from("memberships").select("project_id").eq("user_id", actorId).is("effective_to", null);
  if (error) return true;
  const ids = (ms ?? []).map((m) => m.project_id as string);
  if (ids.length === 0) return false;
  const { data: pp, error: ppError } = await db.from("project_profiles").select("profile_id").in("project_id", ids);
  if (ppError) return true;
  const pids = [...new Set((pp ?? []).map((x) => x.profile_id as string))];
  if (pids.length === 0) return false;
  const { data: local, error: lError } = await db.from("profiles").select("id").in("id", pids).eq("route_class", "local").limit(1);
  return lError ? true : (local ?? []).length > 0;
}

/** Whether AI is on for the project's discovery (discoveryAiState: not paused, an enabled default profile): Discover is then up front
 *  on the draft (REQ-DAY-02). This read opens on a failure, by design (spec REQ-UI-03 (8), AC-104): a failed read counts as on, so
 *  the tab stays up front and not behind "More". The module state is the other way: a failed read of it reads as off (shownState).
 *  tests/ui/load.test.ts pins both. */
export async function aiOn(projectId: string): Promise<boolean> {
  try {
    const db = transitionClient();
    const { data: settings, error } = await db.from("project_settings").select("ai_paused, paused_reason").eq("project_id", projectId).maybeSingle();
    const pf = await loadView<{ profiles: Array<{ is_default: boolean; enabled: boolean }> }>("project_profiles_view", { p_project: projectId });
    if (error || !("data" in pf)) return true;
    return discoveryAiState(settings as { ai_paused: boolean; paused_reason: string | null } | null, pf.data.profiles).available;
  } catch { return true; }
}

/** S's switch of remote MCP for a screen (T-CH01-05), read once per request: null when the read failed, which a screen shows as such. */
export const remoteMcpNow = cache(() => remoteMcpStateOrNull(transitionClient()));

/** The admission-ended decisions for S's screens (REC-AUDIT-006 DB1-9): null when the read failed. */
export const admissionEndsNow = cache(async () => readAdmissionEnds(transitionClient()));
