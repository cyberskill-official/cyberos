// GET /api/v1/admin/attestations — S lists every paired device's attestations by identifier with their state (REQ-AI-14, AC-63;
// T-STATE01-07; 0108). 401 signed out · 403 unless S. Revoking one goes through DELETE /api/v1/attestations/:id.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { attestationListing } from "@/domain/connector";
import { actor, handle } from "../../../_lib";

export const GET = (req: Request) => handle(req, async () => NextResponse.json(await attestationListing(transitionClient(), await actor())));
