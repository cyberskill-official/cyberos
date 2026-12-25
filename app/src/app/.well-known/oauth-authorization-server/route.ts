// GET /.well-known/oauth-authorization-server - the metadata of the installation's own authorization server (T-CH01-05; spec
// REQ-CH-04; ADR-017 point 6; RFC 8414). An MCP client reads the addresses of the flow here. Any caller reads it, with no sign-in,
// and it holds nothing of the organization. While S's switch is off it answers 403 [channel:remote_mcp_off].
import { NextResponse } from "next/server";
import { requestOriginFrom } from "@/config/installation";
import { transitionClient } from "@/db/server";
import { authorizationServerMetadata, requireRemoteMcpOn } from "@/domain/remoteMcp";
import { handle } from "@/app/api/_lib";

export const dynamic = "force-dynamic";
export const GET = (req: Request) => handle(req, async () => {
  await requireRemoteMcpOn(transitionClient());
  return NextResponse.json(authorizationServerMetadata(requestOriginFrom(req.headers)), { headers: { "cache-control": "no-store" } });
});
