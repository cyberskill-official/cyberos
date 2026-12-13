"use client";
// The controls of pairing (T-CH01-02; spec REQ-CH-03; ADR-017 points 2 and 5; DEC-248 clause 5): the approval of a pairing on
// /connect/cli and the revocation of a paired credential, on /connect and on the Organization screen. Each uses the shared action
// hook: busy until the answer, one request id for each intent, and a refusal announced with its code.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { useActionStatus } from "@/ui/announce";
import { refusal } from "@/ui/refusal";
import type { PairingRequest } from "@/domain/pairing";

/** The attributes of a screen's primary action (REQ-UI-03 (3)): the marker and the design system's primary button. */
const PRIMARY = { className: "cs-button", "data-variant": "primary", "data-primary-action": true } as const;

/** The approval of a CLI pairing. After the approval the browser goes to the CLI's loopback address with the one-time code. The
 *  CLI then exchanges the code for the credential: the credential never appears in the browser. There is no control to refuse:
 *  a person who does not approve closes the page, and the CLI gets no code and stops when its wait of 10 minutes ends. */
export function ApprovePairing({ request }: { request: PairingRequest }) {
  const router = useRouter(); const s = useActionStatus(router); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  const [label, setLabel] = useState(request.deviceLabel);
  const ready = !busy && !done && label.trim().length >= 1 && label.trim().length <= 120;
  async function approve() {
    s.begin(); setBusy(true);
    const r = await api("/connect/authorize", { ...request, deviceLabel: label.trim(), requestId: rid() });
    if (r.ok && typeof r.data?.redirect === "string") {
      setDone(true);
      s.say(`Pairing of ${label.trim()} approved. Go back to the terminal; this page can be closed.`);
      window.location.assign(r.data.redirect as string);
    } else s.fail(refusal(r, "Not paired: "));
    setBusy(false);
  }
  return <form aria-label="Approve the pairing" onSubmit={(e) => { e.preventDefault(); void approve(); }}>
    <p><label>Device name <input value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} disabled={busy || done} /></label></p>
    <button {...PRIMARY} type="submit" disabled={!ready}>Approve the pairing of {label.trim() || "this device"}</button>
    {s.region}
  </form>;
}

/** Revokes one paired credential. The person revokes their own; S revokes any. The credential is refused at its next request. */
export function RevokeCredential({ credentialId, device, person }: { credentialId: string; device: string; person?: string }) {
  const router = useRouter(); const s = useActionStatus(router); const [busy, setBusy] = useState(false);
  const what = person ? `${device} of ${person}` : device;
  async function revoke() {
    s.begin(); setBusy(true);
    const r = await api(`/connect/credentials/${credentialId}?requestId=${rid()}`, undefined, "DELETE");
    if (r.ok) s.say(`The credential of ${what} is revoked. Its next request is refused.`, { refresh: true });   // stays busy: the refreshed page shows it revoked, with no control
    else { s.fail(refusal(r, "Not revoked: ")); setBusy(false); }
  }
  return <div><button disabled={busy} onClick={() => void revoke()}>Revoke the credential of {what}</button>{s.region}</div>;
}
