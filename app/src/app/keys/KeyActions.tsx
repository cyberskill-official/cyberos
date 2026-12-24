"use client";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { useAction } from "@/ui/announce";
import { KEY_NOT_KEPT, refusal } from "@/ui/refusal";
import type { SlotState } from "@/domain/keys";
import { PRIMARY } from "@/ui/primary";

/** The person's own key for one cloud profile (T-KEYS01-03; REQ-KEY-03, REQ-KEY-08; ADR-010 point 3): typed into a password field
 *  with autocomplete off and cleared as it is sent, saved or replaced only where member keys are allowed (`allowed`), removed
 *  whenever one is saved. Each request goes through the shared action hook: busy until settled, the refusal announced in words. */
export function KeyControl({ profileId, name, state, allowed, primary = false }: { profileId: string; name: string; state: SlotState; allowed: boolean; primary?: boolean }) {
  const { run, region, busy } = useAction({ lead: "Not done: " }); const [key, setKey] = useState("");
  const has = state === "saved" || state === "invalid";
  // This save uses the promise form and a new request id for each save, by design (spec REQ-UI-03 (7), AC-93). The intent form
  // keys a retry by the body, so the hook would keep the typed key after the send. The save clears the field as it sends the key.
  const save = () => { const k = key; setKey(""); void run(api("/api/v1/keys", { profileId, key: k, requestId: rid() }), `Your key for ${name} saved; it is never shown again.`,
    { fail: (r) => (r.status === 401 ? refusal(r, "Not done: ", KEY_NOT_KEPT) : null) }); };
  return (
    <form aria-label={`Your key for ${name}`} onSubmit={(e) => { e.preventDefault(); save(); }}>
      {allowed && <>
        <label>{has ? "Replace your key" : "Your key"} <input type="password" autoComplete="off" spellCheck={false} value={key}
          onChange={(e) => setKey(e.target.value)} /></label>{" "}
        <button type="submit" {...(primary ? PRIMARY : {})} disabled={busy || key.length < 20}>{has ? "Replace key" : "Save key"}</button>{" "}</>}
      {has && <button type="button" disabled={busy} onClick={() => void run({ url: "/api/v1/keys", stateful: true, body: { profileId }, method: "DELETE" }, `Your key for ${name} removed.`)}>Remove key</button>}
      {region}
    </form>
  );
}
