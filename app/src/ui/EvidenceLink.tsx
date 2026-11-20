"use client";
import { api } from "@/ui/api";
import { useActionStatus } from "@/ui/announce";
import { refusal } from "@/ui/refusal";
import { sha as fingerprint } from "@/ui/Shell";
// Evidence that opens (T-PILOT01-06, AC-52, REQ-J05-07): the signed link is asked for at the click, so it is fresh; it is valid
// 60 s and signed as a download (objectAccess), and membership is re-checked on every request, so a non-member gets a refusal.
// The result is announced through the shared live regions (T-QUAL01-06).
export function EvidenceLink({ projectId, sha, criterion }: { projectId: string; sha: string; criterion: string }) {
  const s = useActionStatus();
  const open = async () => {
    s.begin();
    const r = await api(`/api/v1/objects/${sha}/access`, { projectId }).catch(() => null);
    if (r?.ok) { s.say(<>Downloading the attachment {fingerprint(sha)}.</>); window.location.assign(r.data.url); }
    else s.fail(refusal(r, "Not opened: "));
  };
  return <>
    <button type="button" aria-label={`open attachment for ${criterion}`} onClick={() => void open()}>Open / download</button> {fingerprint(sha)}
    {s.region}
  </>;
}
