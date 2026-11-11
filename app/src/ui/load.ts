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
