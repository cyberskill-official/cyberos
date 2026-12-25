"use client";
// A person's own settings on My account while SDD is off (REQ-MOD-02; revision v0.26.8, T-STATE02-05, AC-100): remove one's own AI key,
// and turn one's own email notices off. My AI keys (/keys) and My work's notice control are SDD's and are not offered then. Both
// controls use the core's routes and the shared action hook: busy until settled, one request id for each intent, the result announced
// and the page read again.
import { useAction } from "@/ui/announce";

export function RemoveOwnKey({ profileId, name }: { profileId: string; name: string }) {
  const { run, region, busy } = useAction({ lead: "Not done: " });
  return <>
    <button type="button" disabled={busy}
      onClick={() => void run({ url: "/api/v1/account/keys", stateful: true, body: { profileId }, method: "DELETE" }, `Your key for ${name} removed.`)}>Remove your key for {name}</button>
    {region}
  </>;
}

export function TurnNoticesOff() {
  const { run, region, busy } = useAction({ lead: "Not saved: " });
  return <>
    <button type="button" disabled={busy} onClick={() => void run({ url: "/api/v1/account/notices-off", stateful: true, body: {} }, "Email notices are off.")}>Turn email notices off</button>
    {region}
  </>;
}
