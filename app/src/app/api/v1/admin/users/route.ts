// POST /api/v1/admin/users — S admits a user (spec §2; administration exposes no project content). 403 unless S.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { admitUser, requireText, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await admitUser(transitionClient(), {
    userId: requireUuid(b.userId, "userId"), email: requireText(b.email, "email"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 200 });
});
