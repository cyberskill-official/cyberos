"use client";
import { useAction } from "@/ui/announce";
import { refusal } from "@/ui/refusal";
import { sha as fingerprint } from "@/ui/Panel";
// Evidence that opens (T-PILOT01-06, AC-52, REQ-J05-07): the signed link is asked for at the click, so it is fresh; it is valid
// 60 s and signed as a download (objectAccess), and membership is re-checked on every request, so a non-member gets a refusal.
// The result is announced through the shared live regions (T-QUAL01-06). The request goes through the shared action hook, in
// the intent form (T-STATE02-02). The route keeps no request id, so each click gets a new link. The database logs each access
// decision.
export function EvidenceLink({ projectId, sha, criterion }: { projectId: string; sha: string; criterion: string }) {
  const { send, guard, busy, s } = useAction();
  const open = () => guard(async () => {
    s.begin();
    const r = await send({ url: `/api/v1/objects/${sha}/access`, body: { projectId } });
    if (r?.ok) { s.say(<>Downloading the attachment {fingerprint(sha)}.</>); window.location.assign(r.data.url); }
    else s.fail(refusal(r, "Not opened: "));
  });
  return <>
    <button type="button" aria-label={`open attachment for ${criterion}`} disabled={busy} onClick={() => void open()}>Open / download</button> {fingerprint(sha)}
    {s.region}
  </>;
}
