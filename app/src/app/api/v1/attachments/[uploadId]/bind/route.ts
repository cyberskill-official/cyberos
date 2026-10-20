// POST /api/v1/attachments/:uploadId/bind  {requestId} — bind a staged attachment (spec section 7 step 2; architecture section 4
// step 2; REC-AUDIT-004 F-052, DEC-120). The server reads the stored bytes back and recomputes length and SHA-256; only an exact
// match with the staged intent records the object and its binding to the project. 200 bound · 401 signed out · 403 a member who did not
// stage it · 404 unknown upload or not a current member · 409 the object is tombstoned in the project · 422 no bytes stored, bytes that do not match, or an
// expired intent.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { bindAttachment } from "@/domain/attachments";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ uploadId: string }> }) => handle(async () => {
  const { uploadId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await bindAttachment(transitionClient(), { uploadId: requireUuid(uploadId, "uploadId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { headers: { "cache-control": "no-store" } });
});
