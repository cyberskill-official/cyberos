// gen-draft-v1: protected operation PUT /api/v1/projects/:projectId/drafts/:draftId (architecture §3 "Save draft").
// Dependencies are injected; this module imports no database or framework code.

export type SaveDraftArgs = {
  projectId: string;
  draftId: string;
  expectedVersion: number;
  content: Record<string, unknown>;
  actorId: string;
  requestId: string;
};

export type Deps = {
  currentUserId(req: Request): Promise<string | null>;
  saveDraft(args: SaveDraftArgs): Promise<unknown>;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type ParsedBody = { expectedVersion: number; content: Record<string, unknown>; requestId: string };

function parseBody(raw: unknown): ParsedBody | null {
  if (!isPlainObject(raw)) return null;
  const { expectedVersion, content, requestId } = raw;
  if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 0) return null;
  if (!isPlainObject(content)) return null;
  if (typeof requestId !== "string" || !UUID_RE.test(requestId)) return null;
  return { expectedVersion, content, requestId };
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (isPlainObject(err) && typeof err.message === "string") return err.message;
  return String(err);
}

export function createPutHandler(
  deps: Deps,
): (req: Request, ctx: { params: Promise<{ projectId: string; draftId: string }> }) => Promise<Response> {
  return async function PUT(req, ctx) {
    const actorId = await deps.currentUserId(req);
    if (!actorId) return json(401, { error: "UNAUTHENTICATED" });

    let raw: unknown;
    try {
      raw = JSON.parse(await req.text());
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
    } catch (err) {
      const message = errorMessage(err);
      if (/ERR_NOT_FOUND|ERR_FORBIDDEN/.test(message)) return json(404, { error: "NOT_FOUND" });
      if (/ERR_UNPROCESSABLE/.test(message)) return json(422, { error: "UNPROCESSABLE" });
      return json(500, { error: "INTERNAL" });
    }

    const status = isPlainObject(result) ? result.status : undefined;
    if (status === "saved") return json(200, result);
    if (status === "conflict") return json(409, result);
    return json(500, { error: "INTERNAL" });
  };
}
