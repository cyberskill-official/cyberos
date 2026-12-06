// POST /api/v1/admin/god/grants {userId, standingStatement?, requestId} — S grants GOD (REQ-ACC-05, DEC-045; SPEC v0.18 REQ-GOD-01,
// REQ-GOD-03): to an admitted person, or to a service identity with the standing statement S approves with the grant, whose digest
// the grant's entry carries; without it the grant to an identity is refused 422 `standing_statement_missing`. 403 `not_owner` unless S.
// 422 `holder_not_admitted` for a user who is not an admitted person, `statement_not_for_person` for a standing statement with a
// person, `identity_retired` for a retired identity; 422 for a userId naming no one (core:record_missing, which errors.ts gives no
// reason, so the code is only in the message).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { grantGod } from "@/domain/god";
import { DomainError } from "@/domain/errors";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  if (b.standingStatement !== undefined && typeof b.standingStatement !== "string") throw new DomainError("UNPROCESSABLE", "standingStatement must be text");
  const r = await grantGod(transitionClient(), { userId: requireUuid(b.userId, "userId"), standingStatement: b.standingStatement as string | undefined,
    actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: r.status === "granted" ? 201 : 200 });
});
