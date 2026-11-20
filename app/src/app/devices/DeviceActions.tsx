"use client";
// Pairing and attestation controls (T-PLAN03-07, pairing-attestation-gui; EVAL-ATTEST-T2; migrations 0010, 0029, 0031). Every
// statement must be ticked and the configuration digest printed by `npm run connector -- inspect` given before the attestation can
// be sent; the server checks the same (record_attestation) and binds the attestation to that digest for at most 30 days (DEC-083).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { useActionStatus } from "@/ui/announce";
import { refusal } from "@/ui/refusal";
import { attestationStatements, type Runtime } from "@/ui/attestation";

export type CurrentAttestation = { id: string; runtime: Runtime; config_sha256: string; attested_at: string; expires_at: string | null };

/** The attributes of a screen's primary action (REQ-UI-03 (3)): the marker and the design system's primary button. */
const PRIMARY = { className: "cs-button", "data-variant": "primary", "data-primary-action": true } as const;

export function PairingCode({ primary = false }: { primary?: boolean }) {
  const router = useRouter(); const s = useActionStatus(router); const [code, setCode] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function issue() {
    s.begin(); setBusy(true);
    const r = await api("/api/v1/devices/pairing-codes", { requestId: rid() }).catch(() => null);
    if (r?.ok) { setCode(r.data.code as string); s.say(`Pairing code ${r.data.code as string}, valid for 10 minutes.`, { refresh: true }); } else s.fail(refusal(r, "No code: "));
    setBusy(false);
  }
  return <div><button {...(primary ? PRIMARY : {})} disabled={busy} onClick={() => void issue()}>Get a pairing code</button>{code && <p data-shown-value="pairing code">Code: <strong><code>{code}</code></strong> — run <code>npm run connector -- pair {code}</code></p>}{s.region}</div>;
}

export function DeviceControls({ deviceId, name, attestationId }: { deviceId: string; name: string; attestationId: string | null }) {
  const router = useRouter(); const s = useActionStatus(router); const [busy, setBusy] = useState(false);
  async function del(url: string, ok: string) {
    s.begin(); setBusy(true);
    const r = await api(`${url}?requestId=${rid()}`, undefined, "DELETE").catch(() => null);
    if (r?.ok) s.say(ok, { refresh: true });   // stays busy: the refreshed page drops these controls or remounts them (keyed by the attestation)
    else { s.fail(refusal(r, "Not done: ")); setBusy(false); }
  }
  return <div>
    {attestationId && <button disabled={busy} onClick={() => void del(`/api/v1/attestations/${attestationId}`, `Attestation of ${name} revoked.`)}>Revoke the attestation of {name}</button>}{" "}
    <button disabled={busy} onClick={() => void del(`/api/v1/devices/${deviceId}`, `${name} revoked; run npm run connector -- forget on it.`)}>Revoke device {name}</button>
    {s.region}
  </div>;
}

/** `current` is the runtime of the device's current attestation, if any: the form starts on it, and choosing another runtime says
 *  plainly that it replaces it (an Ollama attestation recorded on the LM Studio device by mistake, 2026-11-08). */
export function AttestForm({ deviceId, name, current, primary = false }: { deviceId: string; name: string; current?: Runtime | null; primary?: boolean }) {
  const router = useRouter(); const s = useActionStatus(router); const [open, setOpen] = useState(primary);   // the next step starts open; the device record inside it stays folded (F-UX-04)
  const [runtime, setRuntime] = useState<Runtime>(current ?? "lmstudio"); const [digest, setDigest] = useState(""); const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const statements = attestationStatements(runtime);
  const ready = !busy && /^[0-9a-f]{64}$/.test(digest) && statements.every(([k]) => ticked[k]);
  async function send() {
    s.begin(); setBusy(true);
    const r = await api(`/api/v1/devices/${deviceId}/attestations`, { runtime, configSha256: digest, statements: Object.fromEntries(statements.map(([k]) => [k, true])), requestId: rid() }).catch(() => null);
    if (r?.ok) { setTicked({}); setDigest(""); setOpen(false); s.say(`${name} attested; valid for 30 days while its configuration stays the same.`, { refresh: true }); } else s.fail(refusal(r, "Not attested: "));
    setBusy(false);
  }
  return (
    <form aria-label={`Attest ${name}`} onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <details open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}><summary>Confirm {name} (attestation)</summary>
        <div id={`attest-for-${deviceId}`}>This records the attestation of device <strong>{name}</strong> only, <details className="app-inline-block"><summary>device record</summary><code>{deviceId}</code></details>.{current && current !== runtime ? <strong> It is now attested for {current === "lmstudio" ? "LM Studio" : "Ollama"}; recording this replaces that attestation.</strong> : null}</div>
        <p><label>Runtime <select aria-describedby={`attest-for-${deviceId}`} value={runtime} onChange={(e) => { setRuntime(e.target.value as Runtime); setTicked({}); }}><option value="lmstudio">LM Studio</option><option value="ollama">Ollama</option></select></label>{" "}
          <label>Configuration fingerprint (<span data-shown-value="command"><code>config_sha256</code> from <code>npm run connector -- inspect</code></span>) <input value={digest} onChange={(e) => setDigest(e.target.value.trim().toLowerCase())} size={64} pattern="[0-9a-f]{64}" /></label></p>
        <fieldset><legend>I confirm on this workstation, now:</legend>
          {statements.map(([k, text]) => <p key={k}><label><input type="checkbox" checked={!!ticked[k]} onChange={(e) => setTicked({ ...ticked, [k]: e.target.checked })} /> {text}</label></p>)}
        </fieldset>
        <button {...(primary ? PRIMARY : {})} type="submit" disabled={!ready}>Record the attestation of {name}</button>
      </details>
      {s.region}
    </form>
  );
}
