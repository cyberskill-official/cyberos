// POST /connect/authorize - the authorization-code endpoint of pairing (T-CH01-02; spec REQ-CH-03, REQ-CH-06; ADR-017 points 2, 4,
// 5 and 6; RFC 6749 section 4.1, RFC 7636). The signed-in person approves a pairing on /connect/cli. This route makes a one-time
// code, gives its SHA-256 and the PKCE challenge to approve_pairing, and answers the client's redirect address with the code and
// the client's state. The browser then goes to that address. The code is shown once, there, and the database keeps only its hash.
// The route is an approval route (modules.ts): the reader refuses any bearer on it with [channel:approval_needs_session], and
// approve_pairing refuses every channel but session. `person` is the id of the person whom the page showed: the sign-in of a browser can
// change while a page stays open, and then the route refuses with [channel:person_changed]. Body: { clientId, redirectUri, codeChallenge, codeChallengeMethod, state,
// person, requestId }, and deviceLabel for the CLI or resource for a remote MCP client. The CLI has its own client id and a loopback
// redirect address. Any other client id is a registered MCP client (T-CH01-05): /connect/mcp shows its name and its redirect host,
// the credential has the source remote_mcp, and its label is the client's short id. approve_pairing verifies the client id itself. S's switch refuses it while it is off.
import { NextResponse } from "next/server";
import { requestOriginFrom } from "@/config/installation";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { approvePairing, CLI_CLIENT_ID, newPairingCode, pairingCodeMatches, pairingRequestOf, redirectWithCode, type FlowParams } from "@/domain/pairing";
import { channelRefusal, samePerson } from "@/domain/channels";
import { mcpClient, mcpPairingRequestOf, requireRemoteMcpOn } from "@/domain/remoteMcp";
import { actor, handle, json } from "@/app/api/_lib";

const bad = (what: string) => new DomainError("UNPROCESSABLE", `[core:input_shape] An input is not of the shape the operation takes: ${what}`);

/** What approve_pairing needs of a checked request. */
type Approval = { client: string; deviceLabel: string; source: "cli" | "remote_mcp"; codeChallenge: string; redirectUri: string; state: string | null };

/** The CLI's request, with the same checks as its page (pairingRequestOf), so the page never offers what this route refuses. */
function cliApproval(b: Record<string, unknown>, flow: FlowParams): Approval {
  if (typeof b.deviceLabel !== "string" || b.deviceLabel.trim().length < 1 || b.deviceLabel.trim().length > 120) throw bad("the device name has 1 to 120 characters");
  const p = pairingRequestOf({ ...flow, device: b.deviceLabel });
  if ("invalid" in p) throw bad(p.invalid);
  return { client: p.clientId, deviceLabel: p.deviceLabel, source: "cli", codeChallenge: p.codeChallenge, redirectUri: p.redirectUri, state: p.state };
}
/** The request of a remote MCP client, with the same checks as its page (mcpPairingRequestOf). */
async function mcpApproval(req: Request, b: Record<string, unknown>, flow: FlowParams): Promise<Approval> {
  const db = transitionClient();
  const client = await mcpClient(db, b.clientId);
  if (client) await requireRemoteMcpOn(db);   // a client that is not registered is refused as such, whatever the switch
  if (b.resource != null && typeof b.resource !== "string") throw bad("the resource is text");
  const p = mcpPairingRequestOf({ ...flow, response_type: "code", resource: b.resource ?? undefined }, client, requestOriginFrom(req.headers));
  if ("invalid" in p) throw bad(p.invalid);
  return { client: p.clientId, deviceLabel: p.label, source: "remote_mcp", codeChallenge: p.codeChallenge, redirectUri: p.redirectUri, state: p.state };
}

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  if (!samePerson(requireUuid(b.person, "person"), actorId)) throw new DomainError("FORBIDDEN", channelRefusal("person_changed"));
  if (b.state != null && typeof b.state !== "string") throw bad("the state is text");
  const flow: FlowParams = { client_id: b.clientId as string, redirect_uri: b.redirectUri as string, code_challenge: b.codeChallenge as string,
    code_challenge_method: b.codeChallengeMethod as string, state: b.state ?? undefined };
  const { state, ...p } = b.clientId === CLI_CLIENT_ID || typeof b.clientId !== "string" ? cliApproval(b, flow) : await mcpApproval(req, b, flow);
  const code = newPairingCode();
  const r = await approvePairing(transitionClient(), { code, ...p, actorId, requestId: requireUuid(b.requestId, "requestId") });
  // a replay of the same request id answers the earlier pairing, which holds another code: never redirect with a code the
  // database does not hold (review L-6); the person approves again with a new request
  if (!(await pairingCodeMatches(transitionClient(), r.pairing_id, code)))
    throw new DomainError("CONFLICT", "This request was already used for an earlier approval. Approve the pairing again.");
  return NextResponse.json({ status: r.status, expires_at: r.expires_at, redirect: redirectWithCode(p.redirectUri, code, state) },
    { headers: { "cache-control": "no-store" } });
});
