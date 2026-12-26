// GET /.well-known/oauth-protected-resource/api/v1/mcp - the metadata of the endpoint /api/v1/mcp (T-CH01-05; spec REQ-CH-04; ADR-017
// point 6; RFC 9728). The endpoint's 401 names this address, and this answer names the authorization server: the installation
// itself. Any caller reads it, with no sign-in. While S's switch is off it answers 403 [channel:remote_mcp_off].
import { NextResponse } from "next/server";
import { requestOriginFrom } from "@/config/installation";
import { transitionClient } from "@/db/server";
import { protectedResourceMetadata, requireRemoteMcpOn } from "@/domain/remoteMcp";
import { handle } from "@/app/api/_lib";

export const dynamic = "force-dynamic";
export const GET = (req: Request) => handle(req, async () => {
  await requireRemoteMcpOn(transitionClient());
  return NextResponse.json(protectedResourceMetadata(requestOriginFrom(req.headers)), { headers: { "cache-control": "no-store" } });
});
