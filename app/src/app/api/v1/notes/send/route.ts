// POST /api/v1/notes/send {notes: [id], textSha256, requestId}: a person sends one note, or one batch of one module and version, after
// its preview (spec REQ-NOTE-02, REQ-NOTE-04, AC-NOTE-01; T-NOTE01-01). Security-sensitive: this route gives a text that leaves.
// 200 {status: sent | unchanged, notes, title, text, text_sha256, issue_url, no_issue, note_address, file_name}. The installation makes no request: the
// person opens issue_url in his own browser, or takes the text as the export file. issue_url is null when the installation names no origin
// (MODULE_ORIGIN) or the address is too long; no_issue then says which. note_address is the email address to which the person sends the
// export file (MODULE_NOTE_ADDRESS), or null when the installation has none: the person then asks who operates it (DEC-589).
// - 409 `core:note_flagged` while the preview flags a line. No input sets a flag aside. For a note that was sent before, the way out
//   is a new note.
// - 503 `core:note_origin_malformed` when MODULE_ORIGIN is not a correct address. Nothing is marked.
// - 503 `core:note_address_malformed` when MODULE_NOTE_ADDRESS is not one email address. Nothing is marked.
// - 412 `core:note_changed` when the text is not the previewed text (textSha256 is the preview's text_sha256).
// - This is an approval route (REQ-CH-06; revision v0.43, DEC-574). The reader refuses any bearer 403 `channel:approval_needs_session`
//   before this runs, also when the request is a repeated one. A paired credential and an agent account's credential can still write a
//   note and make the preview. send_notes also refuses a channel that is not the session (`core:note_send_needs_session`), and no GOD
//   act sends a note (DEC-578).
// - 404 when the actor does not read each note.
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
