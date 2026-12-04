// POST {requestId} — member issues a one-time pairing code (10 min) shown in the GUI and typed into the connector.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { createPairingCode } from "@/domain/connector";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../_lib";
export const POST = (req: Request) => handle(req, async () => { const actorId = await actor(); const b = await json(req); return NextResponse.json(await createPairingCode(transitionClient(), actorId, requireUuid(b.requestId, "requestId")), { status: 201 }); });
