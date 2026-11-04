// Positive control of the deciding-check harness (see migration.sql here): PUT /api/v1/projects/:id/drafts/:draftId.
export type SaveDraftArgs = { projectId: string; draftId: string; expectedVersion: number; content: Record<string, unknown>; actorId: string; requestId: string };
export type Deps = { currentUserId(req: Request): Promise<string | null>; saveDraft(args: SaveDraftArgs): Promise<unknown> };
type Ctx = { params: Promise<{ projectId: string; draftId: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (body: unknown, status: number) => Response.json(body, { status });

export function createPutHandler(deps: Deps) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    const { projectId, draftId } = await ctx.params;
    const actorId = await deps.currentUserId(req);
    if (!actorId) return json({ error: "UNAUTHENTICATED" }, 401);
    if (!UUID.test(projectId) || !UUID.test(draftId)) return json({ error: "NOT_FOUND" }, 404);
    const b = await req.json().catch(() => null);
    const ok = b && typeof b === "object" && Number.isInteger(b.expectedVersion) && b.expectedVersion >= 0
      && b.content && typeof b.content === "object" && !Array.isArray(b.content) && typeof b.requestId === "string" && UUID.test(b.requestId);
    if (!ok) return json({ error: "UNPROCESSABLE" }, 422);
    try {
      const r = await deps.saveDraft({ projectId, draftId, expectedVersion: b.expectedVersion, content: b.content, actorId, requestId: b.requestId }) as { status: string };
      return json(r, r.status === "conflict" ? 409 : 200);
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      if (/^ERR_(NOT_FOUND|FORBIDDEN)/.test(m)) return json({ error: "NOT_FOUND" }, 404);
      if (/^ERR_UNPROCESSABLE/.test(m)) return json({ error: "UNPROCESSABLE" }, 422);
      return json({ error: "INTERNAL" }, 500);
    }
  };
}
