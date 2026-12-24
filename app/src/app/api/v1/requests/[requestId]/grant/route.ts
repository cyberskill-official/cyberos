// POST /api/v1/requests/:requestId/grant {requestId}: the person who_grants names grants a request of a kind that has no act of
// its own (spec REQ-INB-02, REQ-INB-04; ADR-019 point 3; T-AGT01-02). It writes one append-only grant record and sets the
// request granted.
// - 200 {status: granted, grant_id, request}. 200 {status: unchanged, request} for a request that is not pending.
// - This is an approval. The reader refuses any bearer 403 `channel:approval_needs_session` before this runs (REQ-CH-06).
// - 404 for a person who is not a party to the request. 403 `agent:not_request_granter` for a party who is not that person, an
//   agent account always.
// - 403 `agent:request_own_grant` for the person who raised the request, when the rule names that person after the raise. This
//   check comes after the check of who_grants and before the checks of the state and the kind (revision v0.27.4 Q6).
//   A GOD holder who grants for S gets the same code when S raised the request, other than for a gate or an acceptance request
//   (request_holder_may_grant, migration 0241). The list's `holder_may_grant` reads the same rule.
// - 412 `agent:request_stale` when the subject changed after the request was raised, or when its raiser no longer passes the
//   checks of a new request. The request is then stale.
// - 422 `core:input_shape` for a gate, acceptance or GOD act request: its own act, on its own screen, grants it.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
import { grantRequest } from "../../_inbox";

type Ctx = { params: Promise<{ requestId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { requestId } = await ctx.params;
  return NextResponse.json(await grantRequest(transitionClient(), { requestId: requireUuid(requestId, "requestId"), actorId,
    idempotencyKey: requireUuid(b.requestId, "body requestId") }));
});
