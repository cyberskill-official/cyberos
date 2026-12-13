import { frameData, loadView } from "@/ui/load";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { offScreen } from "@/ui/ModuleOff";
import { DirectionTokenList } from "@/ui/DirectionTokens";
import type { DirectionTokenView } from "@/domain/godActs";
export const dynamic = "force-dynamic";

// My account (spec REQ-GOD-09, REQ-UI-03 (1); revision v0.26.8, T-GOD02-09): the core's screen that the signed-in account in the frame
// opens. It lists the person's own direction tokens with their states, read from the server (my_direction_tokens), each with a
// revoke control: a revoked token no longer lets an act be proposed or approved. T-STATE02-05 adds its own part to this screen.
export default async function AccountPage() {
  const moduleOff = await offScreen("/account"); if (moduleOff) return moduleOff;   // the module gate; the core's screen is never off
  const v = await loadView<{ tokens: DirectionTokenView[] }>("my_direction_tokens", {});
  if (v.actorId === null) return <Gate state="signed-out" />;
  if ("error" in v) return <Gate state={v.error} />;
  const frame = await frameData();
  return (
    <Shell frame={{ ...frame, here: "/account" }}>
      <h1>My account</h1>
      <p data-purpose>What is yours in this installation. A direction token lets an agent you direct propose override acts in one
        session; each act waits for your approval. Revoke a token when the agent no longer needs it.</p>
      <Panel title="My direction tokens">
        <DirectionTokenList tokens={v.data.tokens} who="identity" />
      </Panel>
      <Panel title="Connected devices">
        <p>The CLI and MCP clients act with your rights. Each client has its own paired credential. <a href="/connect">Open Connected devices</a> to pair the CLI or to revoke a device.</p>
      </Panel>
    </Shell>
  );
}
