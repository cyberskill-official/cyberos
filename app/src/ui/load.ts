// Server-side page loaders: identity from the session cookie, reads through the view functions (per-call checks).
import { currentUserId, transitionClient } from "@/db/server";
export type Loaded<T> = { actorId: string; data: T } | { actorId: null } | { actorId: string; error: "FORBIDDEN" | "NOT_FOUND" | "ERROR" };
export async function loadView<T>(fn: string, args: Record<string, unknown>): Promise<Loaded<T>> {
  const actorId = await currentUserId();
  if (!actorId) return { actorId: null };
  const { data, error } = await transitionClient().rpc(fn, { ...args, p_actor: actorId });
  // a malformed id (the uuid cast fails) names nothing: 404 like a missing one, not a failed read (REC-AUDIT-005 ui-server-1#2)
  if (error) return { actorId, error: error.message.includes("ERR_FORBIDDEN") ? "FORBIDDEN" : error.message.includes("ERR_NOT_FOUND") || error.message.includes("invalid input syntax for type uuid") ? "NOT_FOUND" : "ERROR" };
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
export async function frameData(): Promise<{ account: string; owner: boolean; keys: boolean }> {
  const actorId = await currentUserId();
  if (!actorId) return { account: "", owner: false, keys: false };
  const db = transitionClient();
  const [{ data: me, error: meError }, { data: owner, error: ownerError }, { data: keys, error: keysError }] = await Promise.all([
    db.from("users").select("email").eq("id", actorId).maybeSingle(), db.rpc("is_org_admin", { p_user: actorId }), db.rpc("member_keys_offered", {})]);
  if (meError || ownerError || keysError) console.error("frame: read failed:", meError?.message ?? ownerError?.message ?? keysError?.message);
  return { account: (me?.email as string | undefined) ?? "Your account", owner: owner === true, keys: keys === true };
}
