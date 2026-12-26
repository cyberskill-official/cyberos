// POST /api/v1/admin/recovery-imports {projectId, archive (the project archive zip, base64), identityMap?, origin?, requestId} —
// S's trusted recovery import of one project archive into its own project (T-PORT01-03; REQ-EXP-04, AC-23; migration 0093).
// 201 imported (claims only; the same requestId replays the same body) · 401 · 403 not S · 404 unknown project · 409 already imported or a duplicate or
// contradicting event · 422 damaged zip, wrong destination, failed digest, undeclared missing object, no trusted provenance, an
// archive of more than 32 MiB of JSON, a trace not named trace.json or a history not named history.ndjson, a history event that
// this installation logged for another project or for no project (0212).
// It is an approval route (modules.ts approvals; REQ-CH-06, DEC-592; T-CH01-07): the reader refuses any bearer 403
// `[channel:approval_needs_session]`, and import_project_archive refuses each channel but the session again.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { importProjectArchive, readArchive, requireIdentityMap, requireOrigin } from "@/domain/recovery";
import { actor, handle, json } from "../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const projectId = requireUuid(b.projectId, "projectId"); const requestId = requireUuid(b.requestId, "requestId");
  if (typeof b.archive !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.archive)) throw new DomainError("UNPROCESSABLE", "archive is the zip file, base64");
  const archive = readArchive(new Uint8Array(Buffer.from(b.archive, "base64")));
  const r = await importProjectArchive(transitionClient(), { projectId, archive, identityMap: requireIdentityMap(b.identityMap), origin: requireOrigin(b.origin), actorId, requestId });
  return NextResponse.json(r, { status: 201 });
});
