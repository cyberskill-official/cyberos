import { frameData, loadView, moduleStatesNow } from "@/ui/load";
import { ownerAccessEnded } from "@/ui/ownerAccessEnded";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { offScreen } from "@/ui/ModuleOff";
import type { RequestsView } from "@/app/api/v1/requests/_inbox";
import { RequestList } from "./RequestList";
export const dynamic = "force-dynamic";

// The approval inbox (spec REQ-INB-01 to REQ-INB-05, AC-INB-01; ADR-019 points 2 and 3; T-AGT01-03): the core's screen that lists
// each request who_grants names the signed-in person for, and the requests the person raised, read from the server (requests_view).
// The organization owner whose access ended also reads the requests that the owner place grants, and acts on none (owner_reads_request).
// A request shows in the inbox of the person the rule names and in no one else's. A new request shows here at once: the page reads
// the server each time it opens.
export default async function InboxPage() {
  const moduleOff = await offScreen("/inbox"); if (moduleOff) return moduleOff;   // the module gate; the core's screen is never off
  const v = await loadView<RequestsView>("requests_view", {});
  if (v.actorId === null) return <Gate state="signed-out" />;
  if ("error" in v) return <Gate state={v.error} />;
  // an act on a screen of a module that is not on has no link: the list shows why (REQ-MOD-04)
  const states = await moduleStatesNow(); const frame = await frameData(states);
  return (
    <Shell frame={{ ...frame, here: "/inbox" }}>
      <h1>Approval inbox</h1>
      <p data-purpose>The points where an agent stopped and you must act. For a gate, an acceptance or an override act, open the
        act&apos;s own screen and make the act there. For the other requests, grant or decline here. Nobody can grant a stale
        request: its subject changed, or the one who asked for it can no longer ask.</p>
      <Panel title="Waiting for you">
        <RequestList requests={v.data.inbox} list="inbox" states={states} waits={ownerAccessEnded(frame)} />
      </Panel>
      <Panel title="Raised by you">
        <RequestList requests={v.data.raised} list="raised" states={states} />
      </Panel>
    </Shell>
  );
}
