// GET /api/v1/allowance — cap, reset period, reserved and settled amounts for the current period (§13).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { allowanceStatus } from "@/domain/inference";
import { actor, handle } from "../../_lib";
export const GET = () => handle(async () => { await actor(); return NextResponse.json(await allowanceStatus(transitionClient()), { headers: { "cache-control": "no-store" } }); });
