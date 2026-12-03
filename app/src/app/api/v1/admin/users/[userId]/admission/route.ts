// DELETE /api/v1/admin/users/:id/admission {reason, requestId} — S ends a person's admission (T-KEYS01-06; REQ-KEY-09, AC-KEY-03,
// AC-03; DEC-300; migration 0116). 200 ended · 409 refused with its reason (owner, approver, evidence-reviewer, only-god-holder,
// not-admitted) · 403 not-owner · 404 · 422 no reason. Nothing changes on a refusal.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { ADMISSION_END_REFUSALS, endAdmission, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";

export const DELETE = (req: Request, ctx: { params: Promise<{ userId: string }> }) => handle(req, async () => {
  const { userId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await endAdmission(transitionClient(), { userId: requireUuid(userId, "userId"), reason: b.reason, actorId, requestId: requireUuid(b.requestId, "requestId") });
  return r.status === "refused"
    ? NextResponse.json({ ...r, error: r.reason === "not-owner" ? "FORBIDDEN" : "CONFLICT", message: ADMISSION_END_REFUSALS[r.reason] }, { status: r.reason === "not-owner" ? 403 : 409 })
    : NextResponse.json(r);
});
