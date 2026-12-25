// The preview of one note, or of one batch of one module and version (spec REQ-NOTE-02, AC-NOTE-01; T-NOTE01-01). Security-sensitive.
// GET /api/v1/notes/preview?notes=<id>[,<id> ...]: 200 {notes, module, module_version, title, text, text_sha256, flags,
// unseen, files_left_out}. `text` is exactly the text that a send gives. A line that the secret scan flags is hidden in it.
// `unseen` counts the characters that draw nothing and leave with the text: the two rules read the text without them. Nothing leaves the
// installation, and nothing is marked.
// - 404 when the actor does not read each note. 422 `core:input_shape` for notes of two modules or versions, or a text that is too long.
// - 503 `core:storage_unavailable` when the file storage does not answer. A file that the storage does not have is counted in
//   files_left_out.
// - 503 `core:maintenance` in a maintenance window, only when a stored file has no digests yet: the preview must store them. When each
//   file has them, the preview works in a window too.
// - 503 `core:note_files_unread` when the first read of the attachments takes more than one request: the next preview goes on from there.
// - 503 `core:note_check_too_slow` when the database stops the comparison because of its time limit.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { previewNotes } from "@/domain/notes";
import { actor, handle } from "../../../_lib";
import { noteIds } from "../_input";

export const maxDuration = 60;   // the first preview of a project reads its attachments

export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const ids = (new URL(req.url).searchParams.get("notes") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return NextResponse.json(await previewNotes(transitionClient(), { noteIds: noteIds(ids), actorId }), { headers: { "cache-control": "no-store" } });
});
