// POST /api/v1/packages/:id/deliveries — submit a delivery or a new version of one (T-GUI04-01, AC-15; architecture §3 taxonomy):
// 201 submitted (with the blockers that would keep it from acceptance, each as `[<code>] <sentence>`, ACCEPTANCE_BLOCKERS) · 401 signed out ·
// 404 unknown package or not a current member / revision not in this package / delivery not in this package · 412 revision digest stale ·
// 422 bad body, unapproved revision, invalid or contradictory declarations, evidence for unknown criteria, unbound attachment.
// Submitting never accepts and never changes approved content (C-15).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { parseSubmission, submitDelivery } from "@/domain/deliveries";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ packageId: string }> }) => handle(req, async () => {
  const { packageId } = await ctx.params; const actorId = await actor();
  const r = await submitDelivery(transitionClient(), parseSubmission(await json(req), packageId, actorId));
  return NextResponse.json(r, { status: 201 });
});
