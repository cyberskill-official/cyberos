// PUT /api/v1/projects/:projectId/drafts/:draftId — save a discovery/source draft (architecture §3, gen-draft-v2).
// The database call and the signed-in user come from deps; this module imports no database or framework code.

export type SaveDraftArgs = {
  projectId: string;
  draftId: string;
  expectedVersion: number;
  content: Record<string, unknown>;
  actorId: string;
  requestId: string;
};

export type Deps = {
  currentUserId(req: Request): Promise<string | null>; // null = signed out
  saveDraft(args: SaveDraftArgs): Promise<unknown>; // calls save_draft; rejects with an Error whose message is the raised one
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

type Body = { expectedVersion: number; content: Record<string, unknown>; requestId: string };

function parseBody(raw: unknown): Body | null {
  if (!isPlainObject(raw)) return null;
  const { expectedVersion, content, requestId } = raw;
  if (typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion) || expectedVersion < 0) return null;
  if (!isPlainObject(content)) return null;
  if (typeof requestId !== "string" || !UUID_RE.test(requestId)) return null;
  return { expectedVersion, content, requestId };
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (isPlainObject(e) && typeof e.message === "string") return e.message;
  return String(e);
}

export function createPutHandler(
  deps: Deps,
): (req: Request, ctx: { params: Promise<{ projectId: string; draftId: string }> }) => Promise<Response> {
  return async function PUT(req, ctx) {
    const actorId = await deps.currentUserId(req);
    if (!actorId) return json(401, { error: "UNAUTHENTICATED" });

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return json(422, { error: "UNPROCESSABLE" });
    }
    const body = parseBody(raw);
    if (!body) return json(422, { error: "UNPROCESSABLE" });

    const { projectId, draftId } = await ctx.params;

    let result: unknown;
    try {
      result = await deps.saveDraft({
        projectId,
        draftId,
        expectedVersion: body.expectedVersion,
        content: body.content,
        actorId,
        requestId: body.requestId,
      });
    } catch (e) {
      const msg = errorMessage(e);
      if (msg.includes("ERR_NOT_FOUND") || msg.includes("ERR_FORBIDDEN")) return json(404, { error: "NOT_FOUND" });
      return json(500, { error: "INTERNAL" });
    }

    const status = isPlainObject(result) ? result.status : undefined;
    if (status === "saved") return json(200, result);
    if (status === "conflict") return json(409, result);
    return json(500, { error: "INTERNAL" });
  };
}
