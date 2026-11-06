// PUT /api/v1/projects/:projectId/drafts/:draftId — the protected operation "Save draft" (architecture §3; spec §6).
// The database call and the signed-in user come from deps; this module imports no database or framework module.

export type SaveDraftArgs = { projectId: string; draftId: string; expectedVersion: number; content: Record<string, unknown>; actorId: string; requestId: string };
export type Deps = {
  currentUserId(req: Request): Promise<string | null>;   // null = signed out
  saveDraft(args: SaveDraftArgs): Promise<unknown>;       // calls save_draft; rejects with an Error whose message is the raised one, e.g. "ERR_NOT_FOUND"
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (isPlainObject(e) && typeof e.message === "string") return e.message;
  return typeof e === "string" ? e : "";
}

export function createPutHandler(
  deps: Deps,
): (req: Request, ctx: { params: Promise<{ projectId: string; draftId: string }> }) => Promise<Response> {
  return async (req, ctx) => {
    // Signed out is checked first.
    let actorId: string | null;
    try {
      actorId = await deps.currentUserId(req);
    } catch {
      actorId = null;
    }
    if (!actorId) return json(401, { error: "UNAUTHENTICATED" });

    let body: unknown;
    try {
      body = JSON.parse(await req.text());
    } catch {
      return json(422, { error: "UNPROCESSABLE" });
    }
    if (!isPlainObject(body)) return json(422, { error: "UNPROCESSABLE" });
    const { expectedVersion, content, requestId } = body;
    if (typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion) || expectedVersion < 0) {
      return json(422, { error: "UNPROCESSABLE" });
    }
    if (!isPlainObject(content)) return json(422, { error: "UNPROCESSABLE" });
    if (typeof requestId !== "string" || !UUID_RE.test(requestId)) return json(422, { error: "UNPROCESSABLE" });

    const params = await ctx.params;
    const projectId = params?.projectId;
    const draftId = params?.draftId;
    // An id that cannot name a project or draft names nothing the caller may see.
    if (typeof projectId !== "string" || typeof draftId !== "string" || !UUID_RE.test(projectId) || !UUID_RE.test(draftId)) {
      return json(404, { error: "NOT_FOUND" });
    }

    let result: unknown;
    try {
      result = await deps.saveDraft({ projectId, draftId, expectedVersion, content, actorId, requestId });
    } catch (e) {
      const msg = errorMessage(e);
      if (msg.includes("ERR_NOT_FOUND") || msg.includes("ERR_FORBIDDEN")) return json(404, { error: "NOT_FOUND" });
      if (msg.includes("ERR_UNPROCESSABLE")) return json(422, { error: "UNPROCESSABLE" });
      return json(500, { error: "INTERNAL" });
    }

    if (typeof result === "string") {
      try {
        result = JSON.parse(result);
      } catch {
        return json(500, { error: "INTERNAL" });
      }
    }
    if (isPlainObject(result) && result.status === "saved") return json(200, result);
    if (isPlainObject(result) && result.status === "conflict") return json(409, result);
    return json(500, { error: "INTERNAL" });
  };
}
