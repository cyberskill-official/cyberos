// POST — Authorization: Bearer <device token>. 200 {status: claimed|busy|none}; 401 no token; 403 revoked/unknown.
// Polled every 2–5 s while the GUI has an open request (architecture §7); the body carries the neutral request only.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { bearer, claim } from "@/domain/connector";
import { handle } from "../../../_lib";
export const POST = (req: Request) => handle(req, async () => NextResponse.json(await claim(transitionClient(), bearer(req)), { headers: { "cache-control": "no-store" } }));
