// One module-improvement note (spec REQ-NOTE-01, REQ-NOTE-02; T-NOTE01-01). Security-sensitive (access rules).
// GET /api/v1/notes/:noteId: 200 the note, or 404 for an actor who does not read it.
// PUT /api/v1/notes/:noteId {expectedSha256, module, moduleVersion, place, problem, proposal, evidence, requestId}: a reader of the
// note changes its text until nothing is flagged. 200 {status: edited | unchanged, note}.
//   The note in the answer has no text (note_brief), because the request log keeps the answer.
// - 404 for an actor who does not read the note. 409 `core:note_sent` for a sent note.
// - 412 `core:note_changed` when the note changed after the actor opened it (expectedSha256 is its content_sha256).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { editNote, noteView } from "@/domain/notes";
import { requireSha256 } from "@/domain/readpaths";
import { actor, handle, json } from "../../../_lib";
import { noteFields } from "../_input";

type Ctx = { params: Promise<{ noteId: string }> };

export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const { noteId } = await ctx.params;
  const n = await noteView(transitionClient(), { noteId: requireUuid(noteId, "noteId"), actorId });
  if (!n) throw new DomainError("NOT_FOUND");
  return NextResponse.json(n, { headers: { "cache-control": "no-store" } });
});

export const PUT = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { noteId } = await ctx.params;
  return NextResponse.json(await editNote(transitionClient(), { noteId: requireUuid(noteId, "noteId"), expectedSha256: requireSha256(b.expectedSha256), ...noteFields(b),
    actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
