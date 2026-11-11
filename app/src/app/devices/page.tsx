import { currentUserId, transitionClient } from "@/db/server";
import { when } from "@/ui/ItemList";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { attestationEnds, noAttestationText } from "@/ui/attestation";
import { AttestForm, DeviceControls, PairingCode, type CurrentAttestation } from "./DeviceActions";
export const dynamic = "force-dynamic";

// Workstation connections of the signed-in member (T-PLAN03-07, pairing-attestation-gui; REQ-AI-08–11; EVAL-ATTEST-T2): issue a
// pairing code for the connector, see the paired devices and their current T2 attestation, attest or revoke. Only the member's own
// devices are read (the server functions refuse anyone else's: 0010, 0029).
export default async function DevicesPage() {
  const actorId = await currentUserId();
  if (!actorId) return <Gate state="signed-out" />;
  const db = transitionClient();
  const { data: me, error: meError } = await db.from("users").select("admitted_at").eq("id", actorId).maybeSingle();
  if (meError) console.error("devices: user read failed:", meError.message);
  const { data: devices, error } = await db.from("devices").select("id, name, paired_at, revoked_at, last_seen_at").eq("user_id", actorId).order("paired_at", { ascending: false });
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
  return (
    <Shell crumbs={[{ label: "Workstation connections" }]}>
      <h1>Workstation connections</h1>
      {!meError && !me?.admitted_at && <p><strong>Your account is not admitted yet, so pairing and attestation are refused; ask your organization admin to admit it.</strong></p>}
      <Panel title="Pair a workstation">
        <p>The connector on your workstation pairs with a one-time code. Get a code, then run <code>npm run connector -- pair &lt;code&gt;</code> in the repository&apos;s <code>app/</code> folder within 10 minutes.</p>
        <PairingCode />
      </Panel>
      <Panel title="Your paired devices">
        {error ? <p>Your devices are unavailable right now; try again shortly.</p> : (devices ?? []).length === 0 ? <p>No device is paired yet.</p> : <ul>{(devices ?? []).map((d) => {
          const a = current.get(d.id as string);
          return (
            <li key={d.id as string}>
              <strong>{d.name as string}</strong> <small>device <code>{d.id as string}</code>, paired {when(d.paired_at as string)}{d.last_seen_at ? `, last seen ${when(d.last_seen_at as string)}` : ""}</small>
              {d.revoked_at ? <> — revoked</> : <>
                {" — "}{unknown.has(d.id as string) ? "attestation status unavailable right now" : a ? `attested as ${a.id} (${a.runtime}, digest ${a.config_sha256.slice(0, 12)}…), valid until ${until(a)}` : `${none.get(d.id as string)}: protected content cannot use it (tier T2)`}
                <DeviceControls key={a?.id ?? "none"} deviceId={d.id as string} name={d.name as string} attestationId={a ? a.id : null} />
                <AttestForm deviceId={d.id as string} name={d.name as string} current={a?.runtime ?? null} />
              </>}
            </li>);
        })}</ul>}
      </Panel>
    </Shell>
  );
}
