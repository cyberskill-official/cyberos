"use client";
// Pairing and attestation controls (T-PLAN03-07, pairing-attestation-gui; EVAL-ATTEST-T2; migrations 0010, 0029, 0031). Every
// statement must be ticked and the configuration digest printed by `npm run connector -- inspect` given before the attestation can
// be sent; the server checks the same (record_attestation) and binds the attestation to that digest for at most 30 days (DEC-083).
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useActionStatus, useIntentSend } from "@/ui/announce";
import { noAnswer } from "@/ui/outcomes";
import { refusal } from "@/ui/refusal";
import { attestationStatements, type Runtime } from "@/ui/attestation";
import { when } from "@/ui/ItemList";
import { PRIMARY } from "@/ui/primary";

export type CurrentAttestation = { id: string; runtime: Runtime; config_sha256: string; attested_at: string; expires_at: string | null };

/** The time at which the screen hides a code issued after `sentAt` (REC-AUDIT-006 UI-6). The server counts the validity of the code
 *  from the issue, which comes after the click. So this time is never later than the server's time, and the screen never shows a
 *  code that the server already refuses. */
export const codeDeadline = (sentAt: number, expiresInSeconds: number): number => sentAt + expiresInSeconds * 1000;

/** What the pairing code part shows (UI-6): the code until its deadline; "expired" after it; "used" when a page read after the
 *  issue no longer finds an open code, or finds more paired devices than at the issue (the connector paired with it; an older open
 *  code can keep the open-code fact true, review round 1 L-c). `serverOpen`: the page's open-code fact, null when that read failed;
 *  `confirmed`: a page read after the issue found the code open; `pairedGrew`: the count of paired devices grew after the issue. */
export function codeShown(x: { code: string | null; deadline: number; now: number; serverOpen: boolean | null; confirmed: boolean; pairedGrew?: boolean }): "code" | "expired" | "used" | "none" {
  if (x.code === null) return "none";
  if (x.now >= x.deadline) return "expired";
  return x.pairedGrew || (x.confirmed && x.serverOpen === false) ? "used" : "code";
}

/** The count of paired devices that a code compares with (R2-L4). It is the count of the first page read after the issue. The
 *  page on the screen at the click can be old, because another tab can pair a device. If its count is the base, a new code shows
 *  "used" at once. `issuedRead` is the id of the page read at the click. `base` is undefined until a later read arrives. It is
 *  null when that read failed. */
export function codeBase(c: { issuedRead: string | null; base: number | null | undefined }, page: { readId: string | null; paired: number | null }): number | null | undefined {
  if (c.base !== undefined) return c.base;
  return page.readId !== c.issuedRead ? page.paired : undefined;
}

/** Reads the page again when the person comes back to it (UI-6): the tab becomes visible, or the window gets focus (back from the
 *  terminal that ran the pairing command). At most one read in `minGapMs`. Returns the stop function. */
export function refreshOnReturn(o: { doc: { visibilityState: string; addEventListener(t: "visibilitychange", f: () => void): void; removeEventListener(t: "visibilitychange", f: () => void): void };
  win: { addEventListener(t: "focus", f: () => void): void; removeEventListener(t: "focus", f: () => void): void }; refresh: () => void; now?: () => number; minGapMs?: number }): () => void {
  const now = o.now ?? Date.now; const gap = o.minGapMs ?? 5000; let last = -Infinity;
  const back = () => { if (o.doc.visibilityState !== "visible" || now() - last < gap) return; last = now(); o.refresh(); };
  o.doc.addEventListener("visibilitychange", back); o.win.addEventListener("focus", back);
  return () => { o.doc.removeEventListener("visibilitychange", back); o.win.removeEventListener("focus", back); };
}

/** Rendered once by the workstation page: the steps follow a pairing done on the CLI without a manual reload (UI-6). */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => refreshOnReturn({ doc: document, win: window, refresh: () => router.refresh() }), [router]);
  return null;
}

/** `paired`: the count of the person's paired devices that the page read; null when that read failed. `readId`: a new value for
 *  each page read, so the part knows which read came after the issue (R2-L4). */
export function PairingCode({ primary = false, open = null, paired = null, readId = null }: { primary?: boolean; open?: boolean | null; paired?: number | null; readId?: string | null }) {
  const router = useRouter(); const s = useActionStatus(router); const sendIntent = useIntentSend(); const [busy, setBusy] = useState(false);
  // the code is shown once and never read again; only the client clock and the page's open-code fact hide it (UI-6)
  const [code, setCode] = useState<{ code: string; deadline: number; issuedRead: string | null; base: number | null | undefined } | null>(null);
  const [confirmed, setConfirmed] = useState(false); const [now, setNow] = useState(0);
  if (code && open === true && !confirmed) setConfirmed(true);
  if (code && code.base === undefined) { const base = codeBase(code, { readId, paired }); if (base !== undefined) setCode({ ...code, base }); }
  const pairedGrew = code !== null && typeof code.base === "number" && paired !== null && paired > code.base;
  const shown = codeShown({ code: code?.code ?? null, deadline: code?.deadline ?? 0, now, serverOpen: open, confirmed, pairedGrew });
  // back to the page (a timer can run late while the computer sleeps): read the clock again, so an expired code is hidden (L-c)
  useEffect(() => refreshOnReturn({ doc: document, win: window, refresh: () => setNow(Date.now()), minGapMs: 0 }), []);
  useEffect(() => {
    if (!code) return;
    // at the deadline: hide the code and read the page again, so step 1 goes back to "to do"
    const t = setTimeout(() => { setNow(Date.now()); router.refresh(); }, Math.max(0, code.deadline - Date.now()));
    return () => clearTimeout(t);
  }, [code, router]);
  // the time of the first send of the open intent: a code that comes back was issued no earlier than this first send, so the
  // deadline counts from it and is never later than the real one (review round 1, M-1). A retry of a request that got its code
  // gets issued_before and no code (migration 0193)
  const firstSent = useRef<number | null>(null);
  async function issue() {
    s.begin(); setBusy(true);
    const sentAt = Date.now(); firstSent.current ??= sentAt;
    const r = await sendIntent({ url: "/api/v1/devices/pairing-codes", key: "pairing-code", body: {} });
    // a replay of the same request answers issued_before with no code (connector.ts PairingCodeIssue; migration 0193): the intent ends
    if (r.ok && r.data.status === "issued_before") { firstSent.current = null; s.say("This request got its code before. A code shows only once. Get a new code."); }
    else if (r.ok) {
      const from = firstSent.current ?? sentAt; firstSent.current = null;   // the success ends the intent; the next code counts anew
      setCode({ code: r.data.code as string, deadline: codeDeadline(from, Number(r.data.expires_in_seconds) || 600), issuedRead: readId, base: undefined }); setConfirmed(false); setNow(sentAt);
      s.say("Pairing code issued, valid for 10 minutes.", { refresh: true });
    } else {
      // an answered refusal: a later code counts from its own send (round 2, L-1). In doubt the next send has the same id, and its
      // replay gives issued_before with no code (review of a64cd8a33, L-5)
      if (!noAnswer(r)) firstSent.current = null;
      s.fail(refusal(r, "No code: "));
    }
    setBusy(false);
  }
  return <div><button {...(primary ? PRIMARY : {})} disabled={busy} onClick={() => void issue()}>Get a pairing code</button>
    {shown === "code" && code && <p data-shown-value="pairing code">Code: <strong><code>{code.code}</code></strong> — run <code>npm run connector -- pair {code.code}</code> before {when(new Date(code.deadline).toISOString())}</p>}
    {shown === "expired" && <p>The pairing code expired. Get a new code.</p>}
    {shown === "used" && <p>The pairing code is used or no longer valid. The steps below show the paired device.</p>}
    {s.region}</div>;
}

export function DeviceControls({ deviceId, name, attestationId }: { deviceId: string; name: string; attestationId: string | null }) {
  const router = useRouter(); const s = useActionStatus(router); const sendIntent = useIntentSend(); const [busy, setBusy] = useState(false);
  async function del(url: string, ok: string) {
    s.begin(); setBusy(true);
    const r = await sendIntent({ url, body: {}, method: "DELETE", idIn: "query" });
    if (r.ok) s.say(ok, { refresh: true });   // stays busy: the refreshed page drops these controls or remounts them (keyed by the attestation)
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
  const router = useRouter(); const s = useActionStatus(router); const sendIntent = useIntentSend(); const [open, setOpen] = useState(primary);   // the next step starts open; the device record inside it stays folded (F-UX-04)
  const [runtime, setRuntime] = useState<Runtime>(current ?? "lmstudio"); const [digest, setDigest] = useState(""); const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const statements = attestationStatements(runtime);
  const ready = !busy && /^[0-9a-f]{64}$/.test(digest) && statements.every(([k]) => ticked[k]);
  async function send() {
    s.begin(); setBusy(true);
    const r = await sendIntent({ url: `/api/v1/devices/${deviceId}/attestations`, key: `attestation:${deviceId}`, body: { runtime, configSha256: digest, statements: Object.fromEntries(statements.map(([k]) => [k, true])) } });
    if (r.ok) { setTicked({}); setDigest(""); setOpen(false); s.say(`${name} attested; valid for 30 days while its configuration stays the same.`, { refresh: true }); } else s.fail(refusal(r, "Not attested: "));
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
