import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { bearer, renew } from "@/domain/connector";
import { requireUuid } from "@/domain/membership";
import { handle } from "../../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ jobId: string }> }) => handle(async () => { const { jobId } = await ctx.params; return NextResponse.json(await renew(transitionClient(), bearer(req), requireUuid(jobId, "jobId"))); });
