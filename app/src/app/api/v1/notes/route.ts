// Module-improvement notes (spec REQ-NOTE-01, AC-NOTE-01; T-NOTE01-01). Security-sensitive (access rules).
// GET /api/v1/notes[?projectId=][&before=]: 200 {notes, more, projects, reads_outside, may_write, may_send, release_version, send_stopped}.
// `notes` has the 200 newest notes that the actor reads: those of the projects where he is a current member, and for S those written
// outside a project. `more` is true when there are older ones. `before` names the last note of an answer, and the next answer has the
// notes older than it. `may_send` is true only for a person in the signed-in browser session. `release_version` is the version of the
// modules of this installation, or null. `send_stopped` says why the installation cannot send now, or it is null.
// - 404 `core:record_missing` when the actor does not read the note of `before`.
// POST /api/v1/notes {projectId, module, moduleVersion, place, problem, proposal, evidence, requestId}: a person or an agent account
// writes a note, in a project where it is a current member, or outside a project (projectId null). 200 {status: written, note}.
// The note in the answer has no text (note_brief), because the request log keeps the answer.
// - 404 for a project where the actor is not a current member. 403 `core:not_admitted` outside a project.
// - 422 `core:input_shape` for a field of the wrong shape, and for a character that can hide text (HIDING in
//   noteText.ts): a control, direction or tag character, the line separator or the paragraph separator.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { notesView, writeNote } from "@/domain/notes";
import { actor, handle, json } from "../../_lib";
import { noteFields } from "./_input";

export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const query = new URL(req.url).searchParams;
  const id = (name: string) => { const v = query.get(name); return v === null ? null : requireUuid(v, name); };
  return NextResponse.json(await notesView(transitionClient(), { actorId, projectId: id("projectId"), before: id("before") }),
    { headers: { "cache-control": "no-store" } });
});

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await writeNote(transitionClient(), { projectId: b.projectId === null || b.projectId === undefined ? null : requireUuid(b.projectId, "projectId"),
    ...noteFields(b), actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
