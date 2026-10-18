"use client";
import { useState } from "react";
import { api } from "@/ui/api";
// Evidence that opens (T-PILOT01-06, AC-52, REQ-J05-07): the signed link is asked for at the click, so it is fresh; it is valid
// 60 s and signed as a download (objectAccess), and membership is re-checked on every request, so a non-member gets a refusal.
export function EvidenceLink({ projectId, sha, criterion }: { projectId: string; sha: string; criterion: string }) {
  const [msg, setMsg] = useState("");
  const open = async () => {
    const r = await api(`/api/v1/objects/${sha}/access`, { projectId }).catch(() => null);
    if (r?.ok) { setMsg(""); window.location.assign(r.data.url); }
    else setMsg(r ? `Refused (${r.status}): ${r.data?.message ?? r.data?.error ?? ""}` : "Could not reach the server; try again.");
  };
  return <>
    <button type="button" aria-label={`open attachment for ${criterion}`} onClick={() => void open()}>Open / download {sha.slice(0, 12)}…</button>
    {msg && <span role="alert"> {msg}</span>}
  </>;
}
