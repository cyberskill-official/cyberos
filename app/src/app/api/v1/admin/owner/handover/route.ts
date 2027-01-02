// POST /api/v1/admin/owner/handover {userId, requestId} — the current S hands the organization owner role to an admitted person
// (REQ-DIST-14, AC-64; migration 0110). 200 moved.
// 403 `god:not_owner`: not the current S. It is raised; a GOD act that names it runs the handover (revision v0.29).
// 403 `god:recovery_cancel_not_owner`: an owner recovery waits.
// 422 the person refused (not admitted, oneself, not a
// person, failing the first owner's identity checks); a refusal answers `god:not_owner` in `reason` and its state in `cause`
// (T-GOD02-04c, DEC-403), and changes nothing. 409 `core:owner_lock_busy` when the other writes did not stop in time (T-OWNER01-03):
// nothing changed, and the person tries again.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { HANDOVER_REFUSALS, handOverOrgAdmin, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await handOverOrgAdmin(transitionClient(), { userId: requireUuid(b.userId, "userId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  if (r.status === "moved") return NextResponse.json(r, { status: 200 });
  return NextResponse.json({ error: "UNPROCESSABLE", reason: r.reason, cause: r.cause, message: HANDOVER_REFUSALS[r.cause] }, { status: 422 });
});
