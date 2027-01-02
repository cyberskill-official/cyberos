import { headers } from "next/headers";
import Link from "next/link";
import { offScreen } from "@/ui/ModuleOff";
import { requestOriginFrom } from "@/config/installation";
import { currentUserId, transitionClient } from "@/db/server";
import { frameData, loadView, moduleStatesNow } from "@/ui/load";
import { when } from "@/ui/ItemList";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { linkTerms } from "@/ui/StageLine";
import { CHANNEL_CODES } from "@/domain/channels";
import { waitingRequest } from "@/domain/connectReturn";
import { one, type FlowParams, type PairedCredentialRow } from "@/domain/pairing";
import { isLocalRedirect, mcpClient, mcpPairingRequestOf, remoteMcpState } from "@/domain/remoteMcp";
import { ApproveMcpPairing } from "../ConnectActions";
export const dynamic = "force-dynamic";

// Connect an MCP client (T-CH01-05; spec REQ-CH-04, REQ-CH-06; ADR-017 points 4 and 6): the authorization endpoint of the MCP flow
// (RFC 6749 section 4.1.1, RFC 7636, RFC 8707). A client sends the person's browser here. The signed-in person sees the client's
// name and the host that gets the one-time code, and approves in this browser session; the approval is session-only. A request that
// is not valid is never redirected (RFC 6749 section 4.1.2.1): the page says why. A signed-out person gets the sign-in screen, and
// comes back here after the sign-in (domain/connectReturn.ts). The state of the page is no result of an action, so it has no live region.
export default async function ConnectMcpPage({ searchParams }: { searchParams?: Promise<FlowParams> }) {
  const moduleOff = await offScreen("/connect/mcp"); if (moduleOff) return moduleOff;   // the module gate; the core's screen is never off
  const p = (await searchParams) ?? {};
  const person = await currentUserId(); if (!person) return <Gate state="signed-out" waiting={waitingRequest("mcp", p)} signin={one(p, "signin") ?? undefined} />;
  const states = await moduleStatesNow(); const frame = await frameData(states);
  const db = transitionClient();
  const on = await remoteMcpState(db) === "on";
  const r = on ? mcpPairingRequestOf(p, await mcpClient(db, p.client_id), requestOriginFrom(await headers())) : null;
  // the approval ends the person's valid credential of the same client (REQ-CH-03: pairing the same device again replaces it)
  const mine = r && !("invalid" in r) ? await loadView<PairedCredentialRow[]>("my_paired_credentials", {}) : null;
  const known = mine && "data" in mine ? mine.data : null;
  const remote = known?.filter((c) => c.state === "valid" && c.source === "remote_mcp") ?? [];
  const ends = r && !("invalid" in r) ? remote.find((c) => c.device_label === r.label) : undefined;
  // a client that registered again is another client, so its earlier credential stays valid: the person reads which ones there are
  const others = r && !("invalid" in r) ? remote.filter((c) => c.name === r.clientName && c !== ends) : [];
  return (
    <Shell frame={frame}>
      <h1>Connect an MCP client</h1>
      <p data-purpose>An MCP client asks for a credential that acts with your rights for at most 90 days. It can never approve anything for you. You approve only in the browser, when you are signed in.</p>
      {r === null ? <p data-refusal="remote_mcp_off">{CHANNEL_CODES.remote_mcp_off.sentence} {linkTerms(CHANNEL_CODES.remote_mcp_off.clears, states)}</p>
        : "invalid" in r ? <p data-refusal="pairing_request_invalid">This request is not valid: {r.invalid}. Start the connection again in the MCP client, so that it registers again.</p> : (
        <Panel title="Approve a connection you started">
          <p>Client: <strong>{r.clientName}</strong>. The client gave this name itself; CyberOS did not check it.</p>
          {isLocalRedirect(r.redirectUri)
            ? <p>The one-time code goes to a program on this device, at <strong><code>{new URL(r.redirectUri).host}</code></strong>. Approve only if you started that program.</p>
            : <p>The one-time code goes to <strong><code>{new URL(r.redirectUri).host}</code></strong>. Approve only if you know this host.</p>}
          {ends && <p data-replaces={ends.id}>This client already has a valid credential of yours: <strong>{ends.name}</strong>, paired {when(ends.created_at)}. If you approve, the new credential replaces it, and the earlier one is revoked.</p>}
          {others.length > 0 && <p data-same-name={others.length}>This approval does not end your other valid credentials of a client with this name: {others.map((c) => `paired ${when(c.created_at)}`).join("; ")}. A client that registers again gets a new credential each time. Revoke a credential that you do not use on <Link href="/connect">Connected devices</Link>.</p>}
          {known === null && <p>Your paired credentials could not be read. If this client already has a credential of yours, the new one replaces it.</p>}
          <p>If you did not start this connection just now, close this page.</p>
          <ApproveMcpPairing person={person} request={r} />
        </Panel>)}
    </Shell>
  );
}
