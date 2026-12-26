// The route behind each tool, for a call inside this process (T-CH01-05; spec REQ-CH-02; ADR-017 points 3 and 6). The endpoint calls
// a tool's route handler with a new request that carries the caller's own credential. So the route signs the caller in again and
// makes each of its checks, as for a request from outside. No request leaves the installation, and no handler gets an actor from
// the endpoint. The build needs each import written out: tests/api/mcp_remote.test.ts holds this list equal to the declaration.
import type { RouteAnswer, ToolCall } from "@/domain/mcp";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type RouteModule = Partial<Record<ToolCall["method"], unknown>>;
export const TOOL_ROUTES: Readonly<Record<string, () => Promise<RouteModule>>> = {
  "/api/v1/god/acts/[actId]": () => import("../god/acts/[actId]/route"),
  "/api/v1/god/acts/[actId]/cancellation": () => import("../god/acts/[actId]/cancellation/route"),
  "/api/v1/me/turn": () => import("../me/turn/route"),
  "/api/v1/notes": () => import("../notes/route"),
  "/api/v1/notes/[noteId]": () => import("../notes/[noteId]/route"),
  "/api/v1/notes/preview": () => import("../notes/preview/route"),
  "/api/v1/projects": () => import("../projects/route"),
  "/api/v1/deliveries/[deliveryId]": () => import("../deliveries/[deliveryId]/route"),
  "/api/v1/revisions/[revisionId]/trace": () => import("../revisions/[revisionId]/trace/route"),
  "/api/v1/admin/attestations": () => import("../admin/attestations/route"),
  "/api/v1/revisions/[revisionId]/ready": () => import("../revisions/[revisionId]/ready/route"),
  "/api/v1/submissions/[submissionId]/findings": () => import("../submissions/[submissionId]/findings/route"),
  "/api/v1/findings/[findingId]/resolutions": () => import("../findings/[findingId]/resolutions/route"),
  "/api/v1/packages/[packageId]/progress": () => import("../packages/[packageId]/progress/route"),
};

/** The answer of a route handler as its status and its JSON body. */
export async function answerOf(res: Response): Promise<RouteAnswer> {
  return { status: res.status, ok: res.ok, data: await res.json().catch(() => null) };
}
/** Calls the route of a tool with the caller's credential. */
export async function callToolRoute(c: ToolCall, a: { origin: string; authorization: string }): Promise<RouteAnswer> {
  const handler = (await TOOL_ROUTES[c.route]?.())?.[c.method] as Handler | undefined;
  if (!handler) throw new Error(`remote MCP: no handler for ${c.method} ${c.route}`);
  const req = new Request(new URL(c.path, a.origin), { method: c.method,
    headers: { authorization: a.authorization, accept: "application/json", ...(c.body ? { "content-type": "application/json" } : {}) },
    body: c.body ? JSON.stringify(c.body) : undefined });
  return answerOf(await handler(req, { params: Promise.resolve(c.params) }));
}
