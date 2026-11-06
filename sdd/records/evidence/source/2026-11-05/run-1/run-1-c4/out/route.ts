// PUT /api/v1/projects/:projectId/drafts/:draftId — save a discovery draft (architecture §3, gen-draft-v1).
// Database access and the signed-in user come from deps; only the standard Request and Response are used.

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
  saveDraft(args: SaveDraftArgs): Promise<unknown>; // rejects with an Error whose message is the raised one
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type ParsedBody = { expectedVersion: number; content: Record<string, unknown>; requestId: string };

function parseBody(raw: unknown): ParsedBody | null {
  if (!isPlainObject(raw)) return null;
  const { expectedVersion, content, requestId } = raw;
  if (typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion) || expectedVersion < 0) return null;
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
    } catch (err) {
      const message = errorMessage(err);
      if (message.includes("ERR_NOT_FOUND") || message.includes("ERR_FORBIDDEN")) {
        return json(404, { error: "NOT_FOUND" });
      }
      return json(500, { error: "INTERNAL" });
    }

    const parsed = typeof result === "string" ? safeParse(result) : result;
    if (isPlainObject(parsed) && parsed.status === "saved") return json(200, parsed);
    if (isPlainObject(parsed) && parsed.status === "conflict") return json(409, parsed);
    return json(500, { error: "INTERNAL" });
  };
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
