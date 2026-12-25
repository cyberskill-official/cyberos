// DELETE /api/v1/admin/users/:id/admission {reason, requestId} — S ends a person's admission (T-KEYS01-06; REQ-KEY-09, AC-KEY-03,
// AC-03; DEC-300; migration 0116). 200 ended · 409 refused with its code (core:person_is_approver,
// core:person_is_evidence_reviewer, core:admission_not_current; T-GOD02-04c) · 403 `core:not_owner`, or `god:not_owner` (raised) for the owner's own admission or a non-S ending S's or a GOD holder's (T-GOD02-04a review round 1, H3) · 404 · 422 no reason. Nothing changes on a refusal. A refusal cleared by an SDD act (an approver,
// an evidence reviewer) has one remedy. While SDD is off, it is to switch SDD on and then do that act (review round 3, L-D; review round 4,
// L-1). While SDD is not entitled, it is the entitlement's statement and then that act (REQ-ENT-04). screenStates reads SDD's state for
// that refusal only.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { ADMISSION_END_SDD_ACTS, admissionEndMessage, endAdmission, requireUuid } from "@/domain/membership";
import { screenStates } from "@/domain/modules";
import { coreRefusalAnswer } from "@/domain/god";
import { actor, handle, json } from "../../../../../_lib";

export const DELETE = (req: Request, ctx: { params: Promise<{ userId: string }> }) => handle(req, async () => {
  const { userId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await endAdmission(transitionClient(), { userId: requireUuid(userId, "userId"), reason: b.reason, actorId, requestId: requireUuid(b.requestId, "requestId") });
  if (r.status !== "refused") return NextResponse.json(r);
  // anyone but S: core:not_owner, answered as the raised form (0147, review round 1, M3)
  if (r.reason === "core:not_owner") return NextResponse.json({ ...r, ...coreRefusalAnswer("not_owner") }, { status: 403 });
  const states = Object.hasOwn(ADMISSION_END_SDD_ACTS, r.reason) ? await screenStates(transitionClient(), ["sdd"]) : {};
  return NextResponse.json({ ...r, error: "CONFLICT", message: admissionEndMessage(r.reason, states) }, { status: 409 });
});
