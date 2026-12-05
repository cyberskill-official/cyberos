// POST /api/v1/admin/owner/handover {userId, requestId} — the current S hands the organization owner role to an admitted person
// (REQ-DIST-14, AC-64; migration 0110). 200 moved · 403 `core:not_owner`, not the current S · 422 the person refused (not admitted, oneself, not a
// person, failing the first owner's identity checks); a refusal carries its state in `reason` and changes nothing.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { HANDOVER_REFUSALS, handOverOrgAdmin, requireUuid } from "@/domain/membership";
import { coreReasonCode, coreRefusalAnswer } from "@/domain/god";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await handOverOrgAdmin(transitionClient(), { userId: requireUuid(b.userId, "userId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  if (r.status === "moved") return NextResponse.json(r, { status: 200 });
  const core = coreReasonCode(r.reason);   // anyone but S: core:not_owner, answered as the raised form (0147, review round 1, M3)
  if (core) return NextResponse.json(coreRefusalAnswer(core), { status: 403 });
  return NextResponse.json({ error: "UNPROCESSABLE", reason: r.reason, message: HANDOVER_REFUSALS[r.reason] }, { status: 422 });
});
