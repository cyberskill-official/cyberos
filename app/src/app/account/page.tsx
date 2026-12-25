import { UNATTENDED_NOTICE } from "@/ui/noticeText";
import { frameData, hiddenWhy, loadView, moduleStatesNow, offered } from "@/ui/load";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { offScreen } from "@/ui/ModuleOff";
import { DirectionTokenList } from "@/ui/DirectionTokens";
import { RemoveOwnKey, TurnNoticesOff } from "@/ui/OwnSettings";
import { Term } from "@/ui/Term";
import { when } from "@/ui/ItemList";
import type { DirectionTokenView } from "@/domain/godActs";
import type { MyKeysView } from "@/domain/keys";
import { entitlementStatement } from "@/domain/entitlement";
import { moduleOf, moduleUnreadStatement, PART_OPERATIONS, type ModuleStates } from "@/domain/modules";
export const dynamic = "force-dynamic";

// My account (spec REQ-GOD-09, REQ-UI-03 (1); revision v0.26.8, T-GOD02-09): the core's screen that the signed-in account in the frame
// opens. It lists the person's own direction tokens with their states, read from the server (my_direction_tokens), each with a
// revoke control: a revoked token no longer lets an act be proposed or approved. While SDD is off, or its state
// cannot be read, My AI keys and My work's notice control are not offered. Then this screen offers the removal of the person's own
// keys and turning their email notices off, through the core's routes (REQ-MOD-02; T-STATE02-05, AC-100).
export default async function AccountPage() {
  const moduleOff = await offScreen("/account"); if (moduleOff) return moduleOff;   // the module gate; the core's screen is never off
  const v = await loadView<{ tokens: DirectionTokenView[] }>("my_direction_tokens", {});
  if (v.actorId === null) return <Gate state="signed-out" />;
  if ("error" in v) return <Gate state={v.error} />;
  const states = await moduleStatesNow();
  const [frame, ok] = [await frameData(states), await offered(states)];
  const keys = ok("/keys") ? null : await loadView<MyKeysView>("my_provider_keys_view", {});
  const notices = ok(PART_OPERATIONS.noticeSetting) ? null : await loadView<{ email_on: boolean; mail_verified: boolean } | null>("notice_setting_view", {});
  return (
    <Shell frame={{ ...frame, here: "/account" }}>
      <h1>My account</h1>
      <p data-purpose>What is yours in this installation. A direction token lets an agent you direct propose override acts in one
        session; each act waits for your approval. Revoke a token when the agent no longer needs it.</p>
      <Panel title="My direction tokens">
        <DirectionTokenList tokens={v.data.tokens} who="identity" />
      </Panel>
      {keys && <Panel title="My AI keys"><OwnKeys states={states} view={"data" in keys ? keys.data : null} /></Panel>}
      {notices && <Panel title="Email notices"><OwnNotices states={states} view={"data" in notices ? notices.data : null} /></Panel>}
      <Panel title="Connected devices">
        <p>The CLI and MCP clients act with your rights. Each client has its own paired credential. <a href="/connect">Open Connected devices</a> to pair the CLI or to revoke a device.</p>
      </Panel>
    </Shell>
  );
}

const UNREAD = "could not be read just now; try again shortly.";
/** The person's own saved keys, each with its removal. A key is saved or replaced only on My AI keys, which is SDD's. */
function OwnKeys({ view, states }: { states: ModuleStates; view: MyKeysView | null }) {
  if (!view) return <p>Your AI keys {UNREAD}</p>;
  const saved = view.profiles.flatMap((p) => (p.slot.state === "saved" || p.slot.state === "invalid" ? [{ ...p, slot: p.slot }] : []));
  if (saved.length === 0) return <p>You have no saved AI key.</p>;
  return <>
    <p>You can remove a key here while the <Term states={states}>My AI keys</Term> screen is not available. You save or replace a key only on that screen.</p>
    <ul>{saved.map((p) => (
      <li key={p.profile_id} data-key-state={p.slot.state}><strong>{p.name}</strong> <small>{p.provider}</small>: saved {when(p.slot.saved_at)}
        {p.slot.state === "invalid" ? ", not accepted by the provider" : ""}.{" "}<RemoveOwnKey profileId={p.profile_id} name={p.name} /></li>))}</ul>
  </>;
}
/** The person's own email notices. Here they are only turned off; My work, whose notice control is SDD's, turns them on again. */
function OwnNotices({ view, states }: { states: ModuleStates; view: { email_on: boolean; mail_verified: boolean } | null }) {
  if (!view) return <p>Your email notice setting {UNREAD}</p>;
  const sdd = moduleOf(PART_OPERATIONS.noticeSetting, ["operations"]);
  // a state not read is said as unread, and a module that is not entitled with its own statement, never as off (DEC-248 clause 4; ADR-018 point 5)
  const why = sdd && hiddenWhy(states, sdd)?.why;
  const said = !sdd || !why || why === "off" ? null : why === "unread" ? moduleUnreadStatement(sdd) : entitlementStatement(sdd, why);
  return <div data-notices={view.email_on ? "on" : "off"}>
    {!view.mail_verified && <p>Email is not set up for this organization.</p>}
    {view.email_on ? <><p>Email notices are on. {said ? <>{said} If you turn your notices off here, none is sent to you.</>
      : "While SDD is off, no notice is sent. If you turn them off now, none is sent when SDD is on again."} {UNATTENDED_NOTICE}</p><TurnNoticesOff /></>
      : <p>Email notices are off. {UNATTENDED_NOTICE} You can turn them on again on <Term states={states}>My work</Term> when SDD is on.</p>}
  </div>;
}
