// POST /api/v1/notes/send {notes: [id], textSha256, requestId}: a person sends one note, or one batch of one module and version, after
// its preview (spec REQ-NOTE-02, REQ-NOTE-04, AC-NOTE-01; T-NOTE01-01). Security-sensitive: this route gives a text that leaves.
// 200 {status: sent | unchanged, notes, title, text, text_sha256, issue_url, no_issue, file_name}. The installation makes no request: the
// person opens issue_url in his own browser, or takes the text as the export file. issue_url is null when the installation names no origin
// (MODULE_ORIGIN) or the address is too long; no_issue then says which.
// - 409 `core:note_flagged` while the preview flags a line. No input sets a flag aside.
// - 412 `core:note_changed` when the text is not the previewed text (textSha256 is the preview's text_sha256).
// - 403 `core:note_send_needs_session` for a paired credential and for an agent account's credential, also when the request is a
//   repeated one: the person sends in the signed-in browser session. Both can still write a note and make the preview. 404 when the actor does not read each note.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { sendNotes } from "@/domain/notes";
import { requireSha256 } from "@/domain/readpaths";
import { actor, handle, json } from "../../../_lib";
import { noteIds } from "../_input";

export const maxDuration = 60;   // the send makes the preview again

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await sendNotes(transitionClient(), { noteIds: noteIds(b.notes), textSha256: requireSha256(b.textSha256), actorId,
    requestId: requireUuid(b.requestId, "requestId") }), { headers: { "cache-control": "no-store" } });
});
