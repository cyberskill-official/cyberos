// PUT /api/v1/admin/remote-mcp {state, requestId} - S turns remote MCP on or off (T-CH01-05; spec section 27 REQ-CH-04, REQ-CH-06; ADR-017
// points 4 and 6). It is an approval route (modules.ts CORE approvals): the reader refuses a credential with
// `[channel:approval_needs_session]`, and set_remote_mcp refuses every channel but the session again. Anyone but S is refused 403
// `[core:not_owner]`; a state other than on or off 422; an unchanged state answers unchanged and writes nothing. While the state is
// off, each credential of source remote_mcp is refused at its next request. Security-sensitive (access rules): reviewed at high effort.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { fromPostgres } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import type { RemoteMcpState } from "@/domain/remoteMcp";
import { actor, handle, json } from "../../../_lib";

export const PUT = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const { data, error } = await transitionClient().rpc("set_remote_mcp", { p_state: typeof b.state === "string" ? b.state : null, p_actor: actorId, p_request_id: requireUuid(b.requestId, "requestId") });
  if (error) throw fromPostgres(error);
  return NextResponse.json(data as { status: "set" | "unchanged"; state: RemoteMcpState; set_at?: string });
});
