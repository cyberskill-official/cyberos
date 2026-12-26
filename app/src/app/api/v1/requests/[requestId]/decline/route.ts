// POST /api/v1/requests/:requestId/decline {requestId}: the person who_grants names declines a request of any kind (spec
// REQ-INB-02, REQ-INB-04; ADR-019 point 3; T-AGT01-02). It writes one append-only decline record and sets the request declined.
// For a gate, acceptance or GOD act request it writes no verdict: the gate's own records stay as they are.
// - 200 {status: declined, grant_id, request}. 200 {status: unchanged, request} for a request that is not pending, and for a
//   stale request, which gets the stale mark. A request in the state `agent:request_not_approvable_now` is the exception: it is
//   declined as a pending one.
// - This is an approval. The reader refuses any bearer 403 `channel:approval_needs_session` before this runs (REQ-CH-06).
// - 404 for a person who is not a party to the request. 403 `agent:not_request_granter` for a party who is not that person, an
//   agent account always.
// - 403 `agent:request_own_grant` for the person who raised the request, when the rule names that person after the raise. This
//   check comes after the check of who_grants and before the check of the state (revision v0.27.4 Q6).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
import { declineRequest } from "../../_inbox";

type Ctx = { params: Promise<{ requestId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { requestId } = await ctx.params;
  return NextResponse.json(await declineRequest(transitionClient(), { requestId: requireUuid(requestId, "requestId"), actorId,
    idempotencyKey: requireUuid(b.requestId, "body requestId") }));
});
