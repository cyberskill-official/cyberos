// GET /api/v1/deliveries/:id — the delivery's current subject: its latest version and that version's digest (members only; the
// stale-client state of Gate 2 shows it, spec section 13 row 3; REC-AUDIT-004 F-057). 200 · 401 · 404 unknown or not a current member.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError, fromPostgres } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../_lib";

type View = { delivery: { id: string; title: string }; submissions: Array<{ id: string; version: number; content_sha256: string }> };
export const GET = (req: Request, ctx: { params: Promise<{ deliveryId: string }> }) => handle(req, async () => {
  const { deliveryId } = await ctx.params; const actorId = await actor();
  const { data, error } = await transitionClient().rpc("delivery_view", { p_delivery: requireUuid(deliveryId, "deliveryId"), p_actor: actorId });
  if (error) throw fromPostgres(error);
  const v = data as View; const latest = v.submissions[0];   // delivery_view lists versions newest first
  if (!latest) throw new DomainError("NOT_FOUND");
  return NextResponse.json({ delivery_id: v.delivery.id, title: v.delivery.title, latest_version: latest.version, latest_submission_id: latest.id,
    latest_content_sha256: latest.content_sha256 }, { headers: { "cache-control": "no-store" } });
});
