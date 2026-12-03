// GET /api/v1/god/record — the whole GOD record for the organization owner and every current GOD holder, a person or an agent by its
// credential: every entry with its fields, the names it names and its project, and the head (spec SPEC v0.18 §26 REQ-GOD-08;
// ADR-016 point 6; T-GOD02-06; migration 0150). Anyone else 403 `[god:not_god_holder]`.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { godRecordView } from "@/ops/godRecord";
import { actor, handle } from "../../../_lib";

export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor();
  return NextResponse.json(await godRecordView(transitionClient(), actorId), { headers: { "cache-control": "no-store" } });
});
