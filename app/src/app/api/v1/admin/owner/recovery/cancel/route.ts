// POST /api/v1/admin/owner/recovery/cancel {decisionId, requestId} — the current S cancels the pending owner recovery the screen
// showed, named by its decision id (REQ-DIST-15, AC-65; migration 0111), recorded as a decision with the actor and the time. 200
// cancelled · 403 `god:recovery_cancel_not_owner`, not the current S, or an S who got the role by a GOD act (raised, never set aside) · 409 nothing pending (core:record_missing, core:recovery_lapsed) or another one pending (core:recovery_replaced); a refusal carries its
// state in `reason` and changes nothing. 409 `core:owner_lock_busy` when the other writes did not stop in time (T-OWNER01-03):
// nothing changed, and the person tries again.
// No route starts an owner recovery: only the operator's installer command does.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { OWNER_RECOVERY_CANCEL_REFUSALS, cancelOwnerRecovery, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await cancelOwnerRecovery(transitionClient(), { actorId, decisionId: requireUuid(b.decisionId, "decisionId"), requestId: requireUuid(b.requestId, "requestId") });
  if (r.status === "cancelled") return NextResponse.json(r, { status: 200 });
  return NextResponse.json({ error: "CONFLICT", reason: r.reason, message: OWNER_RECOVERY_CANCEL_REFUSALS[r.reason] }, { status: 409 });
});
