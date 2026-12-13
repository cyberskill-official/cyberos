// POST /connect/authorize - the authorization-code endpoint of pairing (T-CH01-02; spec REQ-CH-03, REQ-CH-06; ADR-017 points 2, 4,
// 5 and 6; RFC 6749 section 4.1, RFC 7636). The signed-in person approves a pairing on /connect/cli. This route makes a one-time
// code, gives its SHA-256 and the PKCE challenge to approve_pairing, and answers the client's redirect address with the code and
// the client's state. The browser then goes to that address. The code is shown once, there, and the database keeps only its hash.
// The route is an approval route (modules.ts): the reader refuses any bearer on it with [channel:approval_needs_session], and
// approve_pairing refuses every channel but session. Body: { clientId, redirectUri, codeChallenge, codeChallengeMethod, state,
// deviceLabel, requestId }. Only the CLI's client id and a loopback redirect address are accepted here; remote MCP clients come
// with T-CH01-05.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { approvePairing, newPairingCode, pairingCodeMatches, pairingRequestOf, redirectWithCode } from "@/domain/pairing";
import { actor, handle, json } from "@/app/api/_lib";

const bad = (what: string) => new DomainError("UNPROCESSABLE", `[core:input_shape] An input is not of the shape the operation takes: ${what}`);

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  if (b.state != null && typeof b.state !== "string") throw bad("the state is text");
  if (typeof b.deviceLabel !== "string" || b.deviceLabel.trim().length < 1 || b.deviceLabel.trim().length > 120) throw bad("the device name has 1 to 120 characters");
  // the same checks as the approval page (pairingRequestOf), so the page never offers what this route refuses
  const p = pairingRequestOf({ client_id: b.clientId as string, redirect_uri: b.redirectUri as string, code_challenge: b.codeChallenge as string,
    code_challenge_method: b.codeChallengeMethod as string, state: (b.state as string | null | undefined) ?? undefined, device: b.deviceLabel });
  if ("invalid" in p) throw bad(p.invalid);
  const code = newPairingCode();
  const r = await approvePairing(transitionClient(), { code, client: p.clientId, deviceLabel: p.deviceLabel, source: "cli",
    codeChallenge: p.codeChallenge, redirectUri: p.redirectUri, actorId, requestId: requireUuid(b.requestId, "requestId") });
  // a replay of the same request id answers the earlier pairing, which holds another code: never redirect with a code the
  // database does not hold (review L-6); the person approves again with a new request
  if (!(await pairingCodeMatches(transitionClient(), r.pairing_id, code)))
    throw new DomainError("CONFLICT", "This request was already used for an earlier approval. Approve the pairing again.");
  return NextResponse.json({ status: r.status, expires_at: r.expires_at, redirect: redirectWithCode(p.redirectUri, code, p.state) },
    { headers: { "cache-control": "no-store" } });
});
