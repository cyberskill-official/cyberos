import { frameData, loadView } from "@/ui/load";
import { when } from "@/ui/ItemList";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { TERMS } from "@/ui/terms";
import { CAUSE_TEXT, type KEY_EVENTS, type MyKeysView, type SlotView } from "@/domain/keys";
import { KeyControl } from "./KeyActions";
import { offScreen } from "@/ui/ModuleOff";
import { notAdmittedNow } from "@/ui/notAdmitted";
export const dynamic = "force-dynamic";

// My AI keys (T-KEYS01-03; spec REQ-KEY-03, REQ-KEY-07, REQ-KEY-10, REQ-UI-04): the person's own provider key per cloud profile that
// allows member keys, or on which they have a key or history (my_provider_keys_view, 0115), with its state and saved time as the
// server holds it, never the key; save, replace and remove through the shared action hook; and their own history entries. The
// primary action is saving a key for the first allowed profile without one (PRIMARY_ACTIONS, my-ai-keys).
export default async function KeysPage() {
  const moduleOff = await offScreen("/keys"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const v = await loadView<MyKeysView>("my_provider_keys_view", {});
  if (v.actorId === null) return <Gate state="signed-out" />;
  if ("error" in v && v.error !== "FORBIDDEN") return <Gate state={v.error} />;
  const frame = await frameData();
  const head = <><h1>My AI keys</h1><p data-purpose>{TERMS.find((t) => t.term === "My AI keys")?.explain}</p></>;
  // the view refuses a person who is not admitted (ERR_FORBIDDEN): the screen says why, as My workstation does
  if (!("data" in v)) return (
    <Shell frame={frame}>{head}<p><strong>{notAdmittedNow("you cannot save a key", frame.owner)}</strong></p></Shell>);
  const { profiles, history } = v.data;
  const first = profiles.find((p) => p.member_keys_allowed && (p.slot.state === "none" || p.slot.state === "removed"))?.profile_id;
  return (
    <Shell frame={frame}>
      {head}
      <Panel title="Your keys">
        {profiles.length === 0 ? <p>No AI profile allows members&apos; own keys now, so nothing is needed from you here. The organization owner decides which profiles allow them.</p>
          : <ul>{profiles.map((p) => (
            <li key={p.profile_id} data-profile={p.name}>
              <strong>{p.name}</strong> <small>{p.provider}</small>
              <p data-key-state={p.slot.state}>Your key: {slotText(p.slot)}</p>
              {!p.member_keys_allowed && <p>Members&apos; own keys are not allowed for this profile now.</p>}
              {p.member_keys_allowed && !p.enabled && <p>This profile is disabled; a saved key serves again only when the organization owner enables it.</p>}
              <KeyControl profileId={p.profile_id} name={p.name} state={p.slot.state} allowed={p.member_keys_allowed} primary={p.profile_id === first} />
            </li>))}</ul>}
      </Panel>
      <Panel title="Key history">
        {history.length === 0 ? <p>No key of yours has been saved yet.</p>
          : <ul>{history.map((e, i) => <li key={i}>{when(e.at)}: {e.profile}, {EVENT_TEXT[e.event]}{e.cause ? `, ${CAUSE_TEXT[e.cause]}` : ""}</li>)}</ul>}
      </Panel>
    </Shell>
  );
}

/** A slot's state in plain words (REQ-KEY-07; as the AI tab words the organization's key). */
function slotText(s: SlotView): string {
  if (s.state === "none") return "none saved";
  if (s.state === "removed") return `removed ${when(s.removed_at)}, ${CAUSE_TEXT[s.cause]}`;
  return s.state === "saved" ? `saved ${when(s.saved_at)}` : `not accepted by the provider (invalid): replace or remove it; saved ${when(s.saved_at)}`;
}
const EVENT_TEXT: Record<(typeof KEY_EVENTS)[number], string> = {
  saved: "key saved", replaced: "key replaced", removed: "key removed", marked_invalid: "key not accepted by the provider",
};
