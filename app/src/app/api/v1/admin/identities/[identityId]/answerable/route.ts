// POST /api/v1/admin/identities/:identityId/answerable {personId, requestId}: the organization owner (S) gives an agent or service
// identity another answerable person (spec REQ-GOD-02; ADR-016 point 1; revision v0.26.8, T-GOD02-09). The same transaction keeps
// one record of the change: the identity, the earlier person, the new person, S and the time. 200 {status: changed, identity_id,
// from_user_id, to_user_id, change_id}, or {status: unchanged} when the person already answers for it · 403 `not_answerable_changer`
// for anyone but S · 404 for an unknown identity · 422 `identity_retired` for a retired identity, `answerable_not_person` when the
// person does not exist or is not a person, `answerable_not_admitted` for a person not admitted · 503 during a maintenance window.
// No GOD act sets aside not_answerable_changer, identity_retired or answerable_not_person. An act of S that names
// core:answerable_not_admitted on the identity sets that rule aside (T-GOD02-08, audit M-4). No act reaches it yet:
// god_kind_named() does not name service_identities. The refusal of a paired credential
// and of an agent account's credential (god:session_only) is T-CH01-01's (task row part 8).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { setAnswerablePerson } from "@/domain/identities";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";

type Ctx = { params: Promise<{ identityId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { identityId } = await ctx.params;
  return NextResponse.json(await setAnswerablePerson(transitionClient(), { identityId: requireUuid(identityId, "identityId"),
    personId: requireUuid(b.personId, "personId"), actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
