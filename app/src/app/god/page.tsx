import { frameData, loadView } from "@/ui/load";
import { Gate, Panel, Shell, sha } from "@/ui/Shell";
import { offScreen } from "@/ui/ModuleOff";
import type { GodRecordView } from "@/ops/godRecord";
import { ChangedActList } from "@/ui/DirectionTokens";
import { GodEntryList } from "./GodEntries";
export const dynamic = "force-dynamic";

// The override record (T-GOD02-06; spec SPEC v0.18 §26 REQ-GOD-08, AC-GOD-03 readers part; ADR-016 point 6; plan §6 row GOD-03): the
// GOD record's whole list, for the organization owner and every current holder, read from the server (god_record_view, migration
// 0149); anyone else is refused with the rule's sentence, since the screen's existence is no secret (a project's members read that
// project's entries on its Records tab). Newest first; each entry's statement, codes and fingerprints in expandable detail. The
// export link downloads the record with its manifest, which records the chain checked against the anchor outside the database.
// Each correction shows beside the entry it corrects, and the organization owner records a correction from that entry
// (revision v0.26.8, T-GOD02-09; REQ-GOD-06).
export default async function GodRecordPage() {
  const moduleOff = await offScreen("/god"); if (moduleOff) return moduleOff;   // the module gate (T-MOD01-03); the core's screen is never off
  const v = await loadView<GodRecordView>("god_record_view", {});
  if (v.actorId === null) return <Gate state="signed-out" />;
  if ("error" in v) return <Gate state={v.error} role />;
  const frame = await frameData();
  const { head, entries, can_correct, changed_acts = [] } = v.data;
  return (
    <Shell frame={frame}>
      <h1>Override record</h1>
      <p data-purpose>Every grant and revocation of the override right and every override act, in order, each chained to the one before it. Nothing in it is ever changed or deleted; a nightly check compares it with the newest backup and alerts the operators on any difference.</p>
      <p data-god-head={head.seq}>Newest entry: {head.seq === 0 ? "none yet" : head.seq} {head.seq > 0 && sha(head.entry_sha256, "newest entry fingerprint")}</p>
      <p><a href="/api/v1/god/record/export" download>Export the override record</a></p>
      {/* the owner's exit for an act that nobody can approve (REQ-GOD-09; revision v0.44, T-GOD02-10): shown only when there is one */}
      {changed_acts.length > 0 && (
        <Panel title="Acts to cancel">
          <p>The override right of the holder changed after each of these acts was proposed, so nobody can approve them. Cancel each act that has no use now.</p>
          <ChangedActList acts={changed_acts} />
        </Panel>)}
      {/* each correction beside the entry it corrects; the organization owner records one from the entry (revision v0.26.8) */}
      <GodEntryList entries={entries} title="Entries" empty="The override record has no entries yet." canCorrect={can_correct === true} />
    </Shell>
  );
}
