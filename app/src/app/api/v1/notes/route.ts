// Module-improvement notes (spec REQ-NOTE-01, AC-NOTE-01; T-NOTE01-01). Security-sensitive (access rules).
// GET /api/v1/notes[?projectId=]: 200 {notes, more, projects, reads_outside, may_write, may_send}. `notes` has the 200 newest notes
// that the actor reads, and `more` is true when there are others: those of the projects where he is a current member, and for S those written outside a project.
// POST /api/v1/notes {projectId, module, moduleVersion, place, problem, proposal, evidence, requestId}: a person or an agent account
// writes a note, in a project where it is a current member, or outside a project (projectId null). 200 {status: written, note}.
// The note in the answer has no text (note_brief), because the request log keeps the answer.
// - 404 for a project where the actor is not a current member. 403 `core:not_admitted` outside a project.
// - 422 `core:input_shape` for a field of the wrong shape.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { notesView, writeNote } from "@/domain/notes";
import { actor, handle, json } from "../../_lib";
import { noteFields } from "./_input";

export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const p = new URL(req.url).searchParams.get("projectId");
  return NextResponse.json(await notesView(transitionClient(), { actorId, projectId: p === null ? null : requireUuid(p, "projectId") }),
    { headers: { "cache-control": "no-store" } });
});

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await writeNote(transitionClient(), { projectId: b.projectId === null || b.projectId === undefined ? null : requireUuid(b.projectId, "projectId"),
    ...noteFields(b), actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
