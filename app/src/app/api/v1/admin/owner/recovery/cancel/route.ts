// POST /api/v1/admin/owner/recovery/cancel {requestId} — the current S cancels the pending owner recovery (REQ-DIST-15, AC-65;
// migration 0111), recorded as a decision with the actor and the time. 200 cancelled · 403 not the current S · 409 nothing pending
// (none, or lapsed); a refusal carries its state in `reason` and changes nothing. No route starts an owner recovery: only the
// operator's installer command does.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { OWNER_RECOVERY_CANCEL_REFUSALS, cancelOwnerRecovery, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";

export const POST = (req: Request) => handle(async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await cancelOwnerRecovery(transitionClient(), { actorId, requestId: requireUuid(b.requestId, "requestId") });
  if (r.status === "cancelled") return NextResponse.json(r, { status: 200 });
  const forbidden = r.reason === "not-owner";
  return NextResponse.json({ error: forbidden ? "FORBIDDEN" : "CONFLICT", reason: r.reason, message: OWNER_RECOVERY_CANCEL_REFUSALS[r.reason] }, { status: forbidden ? 403 : 409 });
});
