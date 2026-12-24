import { headers } from "next/headers";
import { offScreen } from "@/ui/ModuleOff";
import { configuredAppOrigin } from "@/config/installation";
import { currentUserId, transitionClient } from "@/db/server";
import { frameData } from "@/ui/load";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { CHANNEL_CODES } from "@/domain/channels";
import type { FlowParams } from "@/domain/pairing";
import { mcpClient, mcpPairingRequestOf, remoteMcpState } from "@/domain/remoteMcp";
import { ApproveMcpPairing } from "../ConnectActions";
export const dynamic = "force-dynamic";

/** The installation's origin for a page: APP_ORIGIN, else the host of the request (a local run). */
async function pageOrigin(): Promise<string> {
  const set = configuredAppOrigin();
  if (set) return set;
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost"}`;
}

// Connect an MCP client (T-CH01-05; spec REQ-CH-04, REQ-CH-06; ADR-017 points 4 and 6): the authorization endpoint of the MCP flow
// (RFC 6749 section 4.1.1, RFC 7636, RFC 8707). A client sends the person's browser here. The signed-in person sees the client's
// name and the host that gets the one-time code, and approves in this browser session; the approval is session-only. A request that
// is not valid is never redirected (RFC 6749 section 4.1.2.1): the page says why. A signed-out person gets the sign-in screen, and
// then opens the client's address again. The state of the page is no result of an action, so it has no live region.
export default async function ConnectMcpPage({ searchParams }: { searchParams?: Promise<FlowParams> }) {
  const moduleOff = await offScreen("/connect/mcp"); if (moduleOff) return moduleOff;   // the module gate; the core's screen is never off
  if (!(await currentUserId())) return <Gate state="signed-out" />;
  const frame = await frameData();
  const db = transitionClient();
  const on = await remoteMcpState(db) === "on";
  const p = (await searchParams) ?? {};
  const r = on ? mcpPairingRequestOf(p, await mcpClient(db, p.client_id), await pageOrigin()) : null;
  return (
    <Shell frame={frame}>
      <h1>Connect an MCP client</h1>
      <p data-purpose>An MCP client asks for a credential that acts with your rights for at most 90 days. It can never approve anything for you. You approve only in the browser, when you are signed in.</p>
      {r === null ? <p data-refusal="remote_mcp_off">{CHANNEL_CODES.remote_mcp_off.sentence} {CHANNEL_CODES.remote_mcp_off.clears}</p>
        : "invalid" in r ? <p data-refusal="pairing_request_invalid">This request is not valid: {r.invalid}. Start the connection again in the MCP client.</p> : (
        <Panel title="Approve a connection you started">
          <p>Client: <strong>{r.clientName}</strong>. The client gave this name itself; CyberOS did not check it.</p>
          <p>The one-time code goes to <strong><code>{new URL(r.redirectUri).host}</code></strong>. Approve only if you know this host.</p>
          <p>If you did not start this connection just now, close this page.</p>
          <ApproveMcpPairing request={r} />
        </Panel>)}
    </Shell>
  );
}
