// POST /api/v1/objects/:sha/access  {projectId} → {url (valid 60 s), mime, size_bytes}
// Membership is re-checked on every call and the decision logged; a removed member gets 404, never a new URL.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { objectAccess, requireSha256 } from "@/domain/readpaths";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ sha: string }> }) => handle(req, async () => {
  const { sha } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await objectAccess(transitionClient(), { sha: requireSha256(sha), projectId: requireUuid(b.projectId, "projectId"), actorId });
  return NextResponse.json(r, { headers: { "cache-control": "no-store" } });
});
