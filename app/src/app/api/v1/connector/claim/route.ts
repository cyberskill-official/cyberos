// POST - Authorization: Bearer <device token>, or a service identity's credential (the identity as its own connector, revision
// v0.26.2: its claim uses the job's queuing GOD act once and carries the material as material_text with material_sha256, T-GOD02-05;
// a job whose act cannot be used, whose material changed or that no act queued ends invalid_request and the answer is none).
// 200 {status: claimed|busy|none}; 401 no token; 403 revoked/unknown, or an identity not holding GOD [god:not_god_holder].
// Polled every 2–5 s while the GUI has an open request (architecture §7); the body carries the neutral request only.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { claim } from "@/domain/connector";
import { connectorCaller, handle } from "../../../_lib";
export const POST = (req: Request) => handle(req, async () => NextResponse.json(await claim(transitionClient(), await connectorCaller(req)), { headers: { "cache-control": "no-store" } }));
