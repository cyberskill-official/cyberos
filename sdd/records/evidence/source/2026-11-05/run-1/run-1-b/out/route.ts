export type SaveDraftArgs = { projectId: string; draftId: string; expectedVersion: number; content: Record<string, unknown>; actorId: string; requestId: string };
export type Deps = {
  currentUserId(req: Request): Promise<string | null>;   // null = signed out
  saveDraft(args: SaveDraftArgs): Promise<unknown>;       // calls save_draft; rejects with an Error whose message is the raised one, e.g. "ERR_NOT_FOUND"
};
export function createPutHandler(deps: Deps): (req: Request, ctx: { params: Promise<{ projectId: string; draftId: string }> }) => Promise<Response> {
  return async (req, ctx) => {
    const userId = await deps.currentUserId(req);
    if (!userId) {
      return new Response(JSON.stringify({ error: "UNAUTHENTICATED" }), { status: 401, headers: { "Content-Type": "application/json" } });
    }

    let body;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: "UNPROCESSABLE" }), { status: 422, headers: { "Content-Type": "application/json" } });
    }

    const { expectedVersion, content, requestId } = body;
    if (typeof expectedVersion !== "number" || typeof content !== "object" || typeof requestId !== "string") {
      return new Response(JSON.stringify({ error: "UNPROCESSABLE" }), { status: 422, headers: { "Content-Type": "application/json" } });
    }

    const { projectId, draftId } = await ctx.params;

    try {
      const result = await deps.saveDraft({ projectId, draftId, expectedVersion, content, actorId: userId, requestId });
      return new Response(JSON.stringify(result), { status: 200, headers: { "Content-Type": "application/json" } });
    } catch (err) {
      if (err.message === "ERR_NOT_FOUND" || err.message === "ERR_FORBIDDEN") {
        return new Response(JSON.stringify({ error: "NOT_FOUND" }), { status: 404, headers: { "Content-Type": "application/json" } });
      } else if (err.message === "ERR_CONFLICT") {
        return new Response(JSON.stringify(err.body), { status: 409, headers: { "Content-Type": "application/json" } });
      } else {
        return new Response(JSON.stringify({ error: "INTERNAL_SERVER_ERROR" }), { status: 500, headers: { "Content-Type": "application/json" } });
      }
    }
  };
}
