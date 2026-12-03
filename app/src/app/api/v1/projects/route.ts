// POST /api/v1/projects — S creates a project with its initial (admitted) approver. 403 unless S; 422 if not admitted.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { createProject, requireText, requireUuid } from "@/domain/membership";
import { myProjects } from "@/domain/readpaths";
import { actor, handle, json } from "../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await createProject(transitionClient(), {
    name: requireText(b.name, "name"), approverId: requireUuid(b.approverId, "approverId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});

// GET /api/v1/projects — only the projects the caller is currently assigned to (REQ-J01-01).
export const GET = (req: Request) => handle(req, async () => NextResponse.json(await myProjects(transitionClient(), await actor()), { headers: { "cache-control": "no-store" } }));
