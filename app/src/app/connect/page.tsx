import { offScreen } from "@/ui/ModuleOff";
import { frameData, loadView, remoteMcpNow } from "@/ui/load";
import { when } from "@/ui/ItemList";
import { Gate, Panel, Shell } from "@/ui/Shell";
import type { PairedCredentialRow } from "@/domain/pairing";
import { configuredAppOrigin } from "@/config/installation";
import { REMOTE_MCP_ENDPOINT } from "@/domain/remoteMcp";
import { RevokeCredential } from "./ConnectActions";
import { credentialText, REMOTE_MCP_OFF_NOTE, SOURCE_TEXT, STATE_TEXT } from "./text";
export const dynamic = "force-dynamic";

// Connected devices (T-CH01-02; spec REQ-CH-03; ADR-017 points 2 and 5; plan §25; DEC-248 clauses 2 and 4): the person's paired
// credentials as the server holds them (my_paired_credentials, migration 0174), each with its device, its source, when it was made,
// expires and was last used, and its state from paired_credential_state(). A valid one has a revoke control. The credential itself
// is never read or shown here: it is shown once, to the CLI that redeemed the code.
export default async function ConnectPage() {
  const moduleOff = await offScreen("/connect"); if (moduleOff) return moduleOff;   // the module gate; the core's screen is never off
  const v = await loadView<PairedCredentialRow[]>("my_paired_credentials", {});
  if (v.actorId === null) return <Gate state="signed-out" />;
  if ("error" in v) return <Gate state={v.error} />;
  const frame = await frameData();
  const rows = v.data;
  // S's switch of remote MCP (T-CH01-05): while it is off, a valid remote MCP credential is refused, and the list says so
  const remoteMcp = await remoteMcpNow();
  const refusedNow = remoteMcp === "off" && rows.some((c) => c.source === "remote_mcp" && c.state === "valid");
  const here = configuredAppOrigin() ?? "<this installation's address>";
  return (
    <Shell frame={frame}>
      <h1>Connected devices</h1>
      <p data-purpose>The CLI and MCP clients you paired act with your rights. Each credential lasts at most 90 days. Revoke one that you do not use.</p>
      <Panel title="Pair the CLI">
        <p>The CLI is the folder <code>cli</code> of the CyberOS release. The person who runs this installation has the release: ask that person for the folder. It needs Node.js 22 or later. In the folder, run <code>npm install --global .</code> one time, and keep the folder: the CLI runs from it.</p>
        <p data-shown-value="command">On the device, run <code>cyberos login {here}</code>. Your browser opens this installation; approve the pairing there.</p>
      </Panel>
      {remoteMcp === "on" && <Panel title="Connect an MCP client">
        <p>In the MCP client, add the address <code>{here}{REMOTE_MCP_ENDPOINT}</code>. Your browser opens this installation; approve the connection there.</p>
      </Panel>}
      <Panel title="Your paired credentials" id="paired-credentials">
        {refusedNow && <p>{REMOTE_MCP_OFF_NOTE}</p>}
        {rows.length === 0 ? <p>You have no paired credential.</p> : <ul>{rows.map((c) => (
          <li key={c.id} data-credential-state={c.state}>
            <strong>{c.name}</strong> <small>through {SOURCE_TEXT[c.source]}</small>{" "}
            <span className="app-tag">{STATE_TEXT[c.state]}</span>{" "}
            <small>paired {when(c.created_at)}, {c.state === "expired" ? "expired" : "expires"} {when(c.expires_at)}, {c.last_used_at ? `last used ${when(c.last_used_at)}` : "never used"}
              {c.revoked_at ? `, revoked ${when(c.revoked_at)}${c.revoked_by_email ? ` by ${c.revoked_by_email}` : ""}` : ""}</small>
            {c.state === "valid" && <RevokeCredential credentialId={c.id} device={credentialText(c)} />}
          </li>))}</ul>}
      </Panel>
    </Shell>
  );
}
