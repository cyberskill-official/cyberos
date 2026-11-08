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

export function PairingCode() {
  const s = useActionStatus(); const [code, setCode] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function issue() {
    s.begin(); setBusy(true);
    const r = await api("/api/v1/devices/pairing-codes", { requestId: rid() }).catch(() => null);
    if (r?.ok) { setCode(r.data.code as string); s.say(`Pairing code ${r.data.code as string}, valid for 10 minutes.`); } else s.fail(refusal(r, "No code: "));
    setBusy(false);
  }
  return <div><button disabled={busy} onClick={() => void issue()}>Get a pairing code</button>{code && <p>Code: <strong><code>{code}</code></strong> — run <code>npm run connector -- pair {code}</code></p>}{s.region}</div>;
}

export function DeviceControls({ deviceId, name, attestationId }: { deviceId: string; name: string; attestationId: string | null }) {
  const router = useRouter(); const s = useActionStatus(router); const [busy, setBusy] = useState(false);
  async function del(url: string, ok: string) {
    s.begin(); setBusy(true);
    const r = await api(`${url}?requestId=${rid()}`, undefined, "DELETE").catch(() => null);
    if (r?.ok) s.say(ok, { refresh: true }); else s.fail(refusal(r, "Not done: "));
    setBusy(false);
  }
  return <div>
    {attestationId && <button disabled={busy} onClick={() => void del(`/api/v1/attestations/${attestationId}`, `Attestation of ${name} revoked.`)}>Revoke the attestation of {name}</button>}{" "}
    <button disabled={busy} onClick={() => void del(`/api/v1/devices/${deviceId}`, `${name} revoked; run npm run connector -- forget on it.`)}>Revoke device {name}</button>
    {s.region}
  </div>;
}

export function AttestForm({ deviceId, name }: { deviceId: string; name: string }) {
  const router = useRouter(); const s = useActionStatus(router);
  const [runtime, setRuntime] = useState<Runtime>("lmstudio"); const [digest, setDigest] = useState(""); const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const statements = attestationStatements(runtime);
  const ready = !busy && /^[0-9a-f]{64}$/.test(digest) && statements.every(([k]) => ticked[k]);
  async function send() {
    s.begin(); setBusy(true);
    const r = await api(`/api/v1/devices/${deviceId}/attestations`, { runtime, configSha256: digest, statements: Object.fromEntries(statements.map(([k]) => [k, true])), requestId: rid() }).catch(() => null);
    if (r?.ok) { setTicked({}); setDigest(""); s.say(`${name} attested; valid for 30 days while its configuration stays the same.`, { refresh: true }); } else s.fail(refusal(r, "Not attested: "));
    setBusy(false);
  }
  return (
    <form aria-label={`Attest ${name}`} onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <details><summary>Attest {name} (tier T2)</summary>
        <p><label>Runtime <select value={runtime} onChange={(e) => { setRuntime(e.target.value as Runtime); setTicked({}); }}><option value="lmstudio">LM Studio</option><option value="ollama">Ollama</option></select></label>{" "}
          <label>Configuration digest (<code>config_sha256</code> from <code>npm run connector -- inspect</code>) <input value={digest} onChange={(e) => setDigest(e.target.value.trim())} size={64} pattern="[0-9a-f]{64}" /></label></p>
        <fieldset><legend>I confirm on this workstation, now:</legend>
          {statements.map(([k, text]) => <p key={k}><label><input type="checkbox" checked={!!ticked[k]} onChange={(e) => setTicked({ ...ticked, [k]: e.target.checked })} /> {text}</label></p>)}
        </fieldset>
        <button type="submit" disabled={!ready}>Record the attestation of {name}</button>
      </details>
      {s.region}
    </form>
  );
}
