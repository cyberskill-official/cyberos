// POST /api/v1/attachments/:uploadId/bind  {requestId} — bind a staged attachment (spec section 7 step 2; architecture section 4
// step 2; REC-AUDIT-004 F-052, DEC-120). The server reads the stored bytes back and recomputes length and SHA-256; only an exact
// match with the staged intent records the object and its binding to the project. 200 bound · 401 signed out · 403 a member who did not
// stage it · 404 unknown upload or not a current member · 409 the object is tombstoned in the project · 422 no bytes stored, bytes that do not match, or an
// expired intent.
// Copy-on-bind (T-PLAN02-05): once bound, the object is copied to the Blob mirror after the response is sent (`after`); the bind
// never waits for or fails on the copy. A copy that fails, or a deployment without the Blob token, leaves the object pending or
// failed for the hourly sweeper (/api/v1/cron/mirror).
import { after, NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { mirrorConfigured, mirrorStores } from "@/db/mirrorStores";
import { bindAttachment } from "@/domain/attachments";
import { requireUuid } from "@/domain/membership";
import { mirrorObject } from "@/domain/mirror";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ uploadId: string }> }) => handle(req, async () => {
  const { uploadId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await bindAttachment(transitionClient(), { uploadId: requireUuid(uploadId, "uploadId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  if (mirrorConfigured()) after(async () => {
    const db = transitionClient();
    try { await mirrorObject(db, mirrorStores(db), r.sha256); }
    catch (e) { console.error("copy-on-bind", r.sha256, e); }   // the sweeper retries within the hour
  });
  return NextResponse.json(r, { headers: { "cache-control": "no-store" } });
});
