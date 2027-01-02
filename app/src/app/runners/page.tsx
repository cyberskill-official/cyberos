import { frameData, loadView, moduleStatesNow } from "@/ui/load";
import { ownerAccessEnded } from "@/ui/ownerAccessEnded";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { offScreen } from "@/ui/ModuleOff";
import type { RunnersView, WorkItem } from "@/app/api/v1/runners/_runners";
import { RunnerList, RunnerSet, WorkItemForm, WorkItemList } from "./RunnerList";
export const dynamic = "force-dynamic";

// The runner screens (spec REQ-RUN-03 to REQ-RUN-05, REQ-RUN-07; ADR-019 point 4; T-RUN01-02): the core's screen that shows each
// runner the person reads, with its state, its current work and its spending against its caps, read from the server (runners_view,
// work_items_view). A runner not heard from for 15 minutes shows so. The person who manages a runner sets its stop switch. Only S
// clears it and sets a runner's profile and caps. S and a project's approver make work items. The page reads the server each time
// it opens, so it shows the state as it is now.
export default async function RunnersPage() {
  const moduleOff = await offScreen("/runners"); if (moduleOff) return moduleOff;   // the module gate; the core's screen is never off
  const v = await loadView<RunnersView>("runners_view", {});
  if (v.actorId === null) return <Gate state="signed-out" />;
  if ("error" in v) return <Gate state={v.error} />;
  const w = await loadView<{ work_items: WorkItem[] }>("work_items_view", { p_project: null });
  if (w.actorId === null) return <Gate state="signed-out" />;
  if ("error" in w) return <Gate state={w.error} />;
  const states = await moduleStatesNow(); const frame = await frameData(states);
  const owner = v.data.can_set_runners; const waits = ownerAccessEnded(frame);   // the owner whose access ended reads, and each act waits
  return (
    <Shell frame={{ ...frame, here: "/runners" }}>
      <h1>Runners</h1>
      <p data-purpose>The runners that do approved work under their agent accounts. A runner claims a work item, works on it under a
        lease and reports what it spends. While its stop switch is set, or a cap or the shared AI budget is reached, it may not claim
        work or write. It still reports that it lives and what it spends, and it keeps its work items. At a cap or the shared AI budget, it may also ask for more spending. A runner not heard from for {v.data.silent_minutes} minutes shows so, also while it is paused or stopped.</p>
      <Panel title="Runners">
        <RunnerList runners={v.data.runners} owner={owner} waits={waits} />
      </Panel>
      {owner ? <Panel title="A runner and its caps">
        <RunnerSet accounts={v.data.agent_accounts} profiles={v.data.profiles} runners={v.data.runners} states={states} />
      </Panel> : null}
      {v.data.projects.length > 0 && !waits ? <Panel title="Make a work item">
        <WorkItemForm projects={v.data.projects} />
      </Panel> : null}
      <Panel title="Work items">
        <WorkItemList items={w.data.work_items} projects={v.data.projects} runners={v.data.runners} waits={waits} />
      </Panel>
    </Shell>
  );
}
