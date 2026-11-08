import { currentUserId, transitionClient } from "@/db/server";
import { Panel, Shell } from "@/ui/Shell";
import { AttestForm, DeviceControls, PairingCode, type CurrentAttestation } from "./DeviceActions";
export const dynamic = "force-dynamic";

// Workstation connections of the signed-in member (T-PLAN03-07, pairing-attestation-gui; REQ-AI-08–11; EVAL-ATTEST-T2): issue a
// pairing code for the connector, see the paired devices and their current T2 attestation, attest or revoke. Only the member's own
// devices are read (the server functions refuse anyone else's: 0010, 0029).
export default async function DevicesPage() {
  const actorId = await currentUserId();
  if (!actorId) return <main><p>Sign in to continue.</p></main>;
  const db = transitionClient();
  const { data: devices } = await db.from("devices").select("id, name, paired_at, revoked_at, last_seen_at").eq("user_id", actorId).order("paired_at", { ascending: false });
  const ids = (devices ?? []).map((d) => d.id as string);
  const { data: atts } = ids.length ? await db.from("device_attestations").select("id, device_id, runtime, config_sha256, attested_at, expires_at")
    .in("device_id", ids).is("superseded_at", null).is("revoked_at", null) : { data: [] };
  const current = new Map((atts ?? []).map((a) => [a.device_id as string, a as unknown as CurrentAttestation]));
  return (
    <Shell crumbs={[{ label: "Workstation connections" }]}>
      <h1>Workstation connections</h1>
      <Panel title="Pair a workstation">
        <p>The connector on your workstation pairs with a one-time code. Get a code, then run <code>npm run connector -- pair &lt;code&gt;</code> in the repository&apos;s <code>app/</code> folder within 10 minutes.</p>
        <PairingCode />
      </Panel>
      <Panel title="Your paired devices">
        {(devices ?? []).length === 0 ? <p>No device is paired yet.</p> : <ul>{(devices ?? []).map((d) => {
          const a = current.get(d.id as string); const expired = a?.expires_at ? new Date(a.expires_at) <= new Date() : false;
          return (
            <li key={d.id as string}>
              <strong>{d.name as string}</strong> <small>device <code>{d.id as string}</code>, paired {String(d.paired_at).slice(0, 10)}{d.last_seen_at ? `, last seen ${String(d.last_seen_at).slice(0, 16).replace("T", " ")} UTC` : ""}</small>
              {d.revoked_at ? <> — revoked</> : <>
                {" — "}{a ? `attested as ${a.id} (${a.runtime}, digest ${a.config_sha256.slice(0, 12)}…)${expired ? ", expired: attest again" : `, valid until ${String(a.expires_at).slice(0, 10)}`}` : "not attested: protected content cannot use it (tier T2)"}
                <DeviceControls deviceId={d.id as string} name={d.name as string} attestationId={a && !expired ? a.id : null} />
                <AttestForm deviceId={d.id as string} name={d.name as string} />
              </>}
            </li>);
        })}</ul>}
      </Panel>
    </Shell>
  );
}
