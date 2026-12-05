// POST /api/v1/admin/owner/recovery/cancel {decisionId, requestId} — the current S cancels the pending owner recovery the screen
// showed, named by its decision id (REQ-DIST-15, AC-65; migration 0111), recorded as a decision with the actor and the time. 200
// cancelled · 403 `core:not_owner`, not the current S · 409 nothing pending (none, or lapsed) or another one pending (replaced); a refusal carries its
// state in `reason` and changes nothing. No route starts an owner recovery: only the operator's installer command does.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { OWNER_RECOVERY_CANCEL_REFUSALS, cancelOwnerRecovery, requireUuid } from "@/domain/membership";
import { coreReasonCode, coreRefusalAnswer } from "@/domain/god";
import { actor, handle, json } from "../../../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await cancelOwnerRecovery(transitionClient(), { actorId, decisionId: requireUuid(b.decisionId, "decisionId"), requestId: requireUuid(b.requestId, "requestId") });
  if (r.status === "cancelled") return NextResponse.json(r, { status: 200 });
  const core = coreReasonCode(r.reason);   // anyone but S: core:not_owner, answered as the raised form (0147, review round 1, M3)
  if (core) return NextResponse.json(coreRefusalAnswer(core), { status: 403 });
  return NextResponse.json({ error: "CONFLICT", reason: r.reason, message: OWNER_RECOVERY_CANCEL_REFUSALS[r.reason] }, { status: 409 });
});
