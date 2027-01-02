"use client";
// The controls of pairing (T-CH01-02; spec REQ-CH-03; ADR-017 points 2 and 5; DEC-248 clause 5): the approval of a pairing on
// /connect/cli, the approval of a remote MCP client on /connect/mcp (T-CH01-05) and the revocation of a paired credential, on /connect and on the Organization screen. Each uses the shared action
// hook: busy until the answer, one request id for each intent, and a refusal announced with its code.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useActionStatus, useIntentSend } from "@/ui/announce";
import { refusal } from "@/ui/refusal";
import type { PairingRequest } from "@/domain/pairing";
import type { McpPairingRequest } from "@/domain/remoteMcp";
import { pageStateMoved, type IntentCall } from "@/ui/outcomes";
import { PRIMARY } from "@/ui/primary";

/** When an approval ends its intent (spec REQ-UI-03 (7), AC-93). A success ends it. A 409 ends it too.
 *  /connect/authorize has no same-id replay. It answers 409 in two cases.
 *  The first case: a retry of the same id after a committed approval. The earlier pairing holds another code.
 *  The second case: an id that another request used.
 *  In both cases the route never sends a code. The next send must use a new request id. */
export const approvalSettled = (r: { ok: boolean; status?: number }): boolean => r.ok || r.status === 409;

/** Sends one approval, with at most one more send (T-STATE02-02 review, M-1). A 409 ended the intent, so the second send has a
 *  new request id. The person clicks once, also after a lost answer. A second 409 goes to the person. There is no third send. */
export async function approveOnce<R extends { ok: boolean; status: number }>(send: (c: IntentCall) => Promise<R>, c: IntentCall): Promise<R> {
  const r = await send(c);
  return r.status === 409 ? send(c) : r;
}

/** The approval of a CLI pairing. After the approval, the browser sends the one-time code to the CLI's loopback address. The
 *  CLI exchanges the code for the credential, so the credential never shows in the browser. There is no control to refuse. A
 *  person who does not approve closes the page. The CLI then gets no code and stops after 10 minutes.
 *  `person`: the person whom the page shows. The server takes the approval of no other person. */
export function ApprovePairing({ person, request, valid }: { person: string; request: PairingRequest; valid: { label: string; paired: string }[] | null }) {
  const router = useRouter(); const s = useActionStatus(router); const sendIntent = useIntentSend(); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  const [label, setLabel] = useState(request.deviceLabel);
  const ends = valid?.find((c) => c.label === label.trim());   // the credential that this approval ends (REQ-CH-03)
  const ready = !busy && !done && label.trim().length >= 1 && label.trim().length <= 120;
  async function approve() {
    s.begin(); setBusy(true);
    const r = await approveOnce(sendIntent, { url: "/connect/authorize", body: { ...request, person, deviceLabel: label.trim() }, settled: approvalSettled });
    if (r.ok && typeof r.data?.redirect === "string") {
      setDone(true);
      s.say(`Pairing of ${label.trim()} approved. Go back to the terminal; this page can be closed.`);
      window.location.assign(r.data.redirect as string);
    } else s.fail(refusal(r, "Not paired: "));
    setBusy(false);
  }
  return <form aria-label="Approve the pairing" onSubmit={(e) => { e.preventDefault(); void approve(); }}>
    <p><label>Device name <input value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} disabled={busy || done} /></label></p>
    {ends && !done && <p data-replaces={ends.label}>You already have a valid credential for a device with this name: <strong>{ends.label}</strong>, paired {ends.paired}. If you approve, the new credential replaces it, and the earlier one is revoked. If that device is another computer, give another name to keep both. A computer keeps one credential: its next <code>cyberos login</code> revokes the earlier one, also with another name.</p>}
    {valid === null && <p>Your paired credentials could not be read. If one of them has this device name, the new credential replaces it.</p>}
    <button {...PRIMARY} type="submit" disabled={!ready}>Approve the pairing of {label.trim() || "this device"}</button>
    {s.region}
  </form>;
}

/** What the approval of a remote MCP client sends: the request that the page checked, without the name, which the server reads. */
export const mcpApprovalBody = ({ clientId, redirectUri, codeChallenge, codeChallengeMethod, state, resource }: McpPairingRequest) =>
  ({ clientId, redirectUri, codeChallenge, codeChallengeMethod, state, resource });
/** The approval of a remote MCP client (T-CH01-05). It sends as ApprovePairing does. The label of the credential is the client's
 *  id, so there is no name to give. The browser then takes the one-time code to the address that the client registered. */
export function ApproveMcpPairing({ person, request }: { person: string; request: McpPairingRequest }) {
  const router = useRouter(); const s = useActionStatus(router); const sendIntent = useIntentSend(); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  const { clientName } = request;
  async function approve() {
    s.begin(); setBusy(true);
    const r = await approveOnce(sendIntent, { url: "/connect/authorize", body: { ...mcpApprovalBody(request), person }, settled: approvalSettled });
    if (r.ok && typeof r.data?.redirect === "string") {
      setDone(true);
      s.say(`Connection of ${clientName} approved. Go back to the MCP client; this page can be closed.`);
      window.location.assign(r.data.redirect as string);
    } else s.fail(refusal(r, "Not connected: "));
    setBusy(false);
  }
  return <form aria-label="Approve the connection" onSubmit={(e) => { e.preventDefault(); void approve(); }}>
    <button {...PRIMARY} type="submit" disabled={busy || done}>Approve the connection of {clientName}</button>
    {s.region}
  </form>;
}

/** Revokes one paired credential. The person revokes their own; S revokes any. The credential is refused at its next request. */
export function RevokeCredential({ credentialId, device, person }: { credentialId: string; device: string; person?: string }) {
  const router = useRouter(); const s = useActionStatus(router); const sendIntent = useIntentSend(); const [busy, setBusy] = useState(false);
  const what = person ? `${device} of ${person}` : device;
  async function revoke() {
    s.begin(); setBusy(true);
    const r = await sendIntent({ url: `/connect/credentials/${credentialId}`, body: {}, method: "DELETE", idIn: "query" });
    if (r.ok) s.say(`The credential of ${what} is revoked. Its next request is refused.`, { refresh: true });   // stays busy: the refreshed page shows it revoked, with no control
    else { s.say(refusal(r, "Not revoked: "), { tone: "alert", refresh: pageStateMoved(r) }); setBusy(false); }
  }
  return <div><button disabled={busy || s.refreshing} onClick={() => void revoke()}>Revoke the credential of {what}</button>{s.region}</div>;
}
