import { randomUUID } from "node:crypto";
import { frameData } from "@/ui/load";
import { currentUserId, transitionClient } from "@/db/server";
import { when } from "@/ui/ItemList";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { attestationEnds, noAttestationText, revokedDeviceText } from "@/ui/attestation";
import { PagePerson } from "@/ui/announce";
import { AttestForm, DeviceControls, PairingCode, RefreshOnReturn, type CurrentAttestation } from "./DeviceActions";
import { nextStep, workstationSteps } from "./steps";
import { offScreen } from "@/ui/ModuleOff";
import { notAdmittedNow } from "@/ui/notAdmitted";
export const dynamic = "force-dynamic";

// My workstation (T-PLAN03-07, pairing-attestation-gui; REQ-AI-08–11; EVAL-ATTEST-T2; as three steps, REQ-J01-07 (3), T-UX01-03):
// issue a pairing code for the connector, see the paired devices and their current T2 attestation, attest or revoke. Only the
// member's own devices and pairing codes are read (the server functions refuse anyone else's: 0010, 0029).
export default async function DevicesPage() {
  const moduleOff = await offScreen("/devices"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const actorId = await currentUserId();
  if (!actorId) return <Gate state="signed-out" />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const db = transitionClient();
  const readId = randomUUID();   // a new value for each read of this page (PairingCode, R2-L4)
  const { data: me, error: meError } = await db.from("users").select("admitted_at").eq("id", actorId).maybeSingle();
  if (meError) console.error("devices: user read failed:", meError.message);
  const { data: devices, error } = await db.from("devices").select("id, name, paired_at, revoked_at, revoked_by, last_seen_at").eq("user_id", actorId).order("paired_at", { ascending: false });
  if (error) console.error("devices: read failed:", error.message);
  // The current attestation as the server judges it (current_attestation, 0031: not superseded or revoked, within its expiry and
  // at most 30 days old), so the page never calls one current that the server would not.
  // With none current, why (REC-AUDIT-005 db-discovery-ai-3#7): the newest attestation not replaced by a newer one says whether
  // the device was never attested, or its attestation was revoked (when, by whom) or expired (when).
  const current = new Map<string, CurrentAttestation>(); const unknown = new Set<string>(); const none = new Map<string, string>();
  for (const d of (devices ?? []).filter((x) => !x.revoked_at)) {   // one call per device: a member has a handful
    const { data: a, error: e } = await db.rpc("current_attestation", { p_device: d.id });
    if (e) { console.error("devices: current_attestation failed:", e.message); unknown.add(d.id as string); continue; }
    if (a) { current.set(d.id as string, a as CurrentAttestation); continue; }
    const { data: last, error: le } = await db.from("device_attestations").select("attested_at, expires_at, revoked_at, revoked_by")
      .eq("device_id", d.id).is("superseded_at", null).order("attested_at", { ascending: false }).limit(1);
    if (le) { console.error("devices: attestation history read failed:", le.message); unknown.add(d.id as string); continue; }
    const iso = (t: unknown) => (t == null ? null : new Date(t as string).toISOString());
    const l = last?.[0];
    none.set(d.id as string, noAttestationText(l ? { attested_at: iso(l.attested_at)!, expires_at: iso(l.expires_at), revoked_at: iso(l.revoked_at), revoked_by: l.revoked_by as string | null } : null, actorId, when));
  }
  const until = (a: CurrentAttestation) => when(attestationEnds(a));
  // the person's own pairing code still open (issued, unused, not expired): step 1 done before the device is paired
  // the database decides whether a code is open, on its own clock (pairing_code_open, 0269)
  const { data: open, error: codeError } = await db.rpc("has_open_pairing_code", { p_user: actorId });
  if (codeError) console.error("devices: pairing code read failed:", codeError.message);
  const openCode = open === true;
  const active = (devices ?? []).filter((d) => !d.revoked_at);
  const steps = workstationSteps({ admitted: meError ? null : !!me?.admitted_at, openCode, paired: active.length > 0,
    confirmed: active.some((d) => current.has(d.id as string)) });
  const next = nextStep(steps);
  // the device whose attestation is the next step: the first paired one without a current attestation
  const toConfirm = next === 3 ? active.find((d) => !current.has(d.id as string) && !unknown.has(d.id as string))?.id : undefined;
  return (
    <Shell frame={{ ...frame, here: "/devices" }}>
      {/* each write names the person whom the page shows; with the key, a code on the screen goes away when the page is of another person */}
      <PagePerson key={actorId} id={actorId}>
      <RefreshOnReturn />
      <h1>My workstation</h1>
      <p data-purpose>Connect your workstation in three steps, so AI work can run on it.</p>
      {!meError && !me?.admitted_at && <p><strong>{notAdmittedNow("pairing and attestation are refused", frame.owner)}</strong></p>}
      <Panel title="Connect your workstation">
        <ol className="app-steps">{steps.map((st) => <li key={st.n} data-step={st.n} data-state={st.state}>
          <strong>{st.title}</strong> <span className="app-tag">{st.state}</span> <small>{st.note}</small>
          {st.n === 1 && <PairingCode primary={next === 1} open={codeError ? null : openCode} paired={error ? null : active.length} readId={readId} />}
          {st.n === 1 && codeError && <p>The page cannot read now whether a pairing code is still open. You can safely get a new code.</p>}
          {st.n === 2 && <p data-shown-value="command">Run <code>npm run connector -- pair &lt;code&gt;</code> in the repository&apos;s <code>app/</code> folder.</p>}
        </li>)}</ol>
      </Panel>
      <Panel title="Your paired devices">
        {error ? <p>Your devices are unavailable right now; try again shortly.</p> : (devices ?? []).length === 0 ? <p>No device is paired yet.</p> : <ul>{(devices ?? []).map((d) => {
          const a = current.get(d.id as string);
          return (
            <li key={d.id as string}>
              <strong>{d.name as string}</strong> <small>paired {when(d.paired_at as string)}{d.last_seen_at ? `, last seen ${when(d.last_seen_at as string)}` : ""}</small>{" "}
              <details className="app-inline-block"><summary>device record</summary>device <code>{d.id as string}</code></details>
              {d.revoked_at ? <> — {revokedDeviceText({ revoked_at: new Date(d.revoked_at as string).toISOString(), revoked_by: d.revoked_by as string | null }, actorId, when)}</> : <>
                {" — "}{unknown.has(d.id as string) ? "attestation status unavailable right now" : a ? <>attested ({a.runtime}), valid until {until(a)}{" "}
                  <details className="app-inline-block"><summary>attestation record</summary>attestation {a.id}, configuration fingerprint <code>{a.config_sha256.slice(0, 12)}…</code></details></> : `${none.get(d.id as string)}: protected content cannot use it`}
                <DeviceControls key={a?.id ?? "none"} deviceId={d.id as string} name={d.name as string} attestationId={a ? a.id : null} />
                <AttestForm deviceId={d.id as string} name={d.name as string} current={a?.runtime ?? null} primary={d.id === toConfirm} />
              </>}
            </li>);
        })}</ul>}
      </Panel>
      </PagePerson>
    </Shell>
  );
}
