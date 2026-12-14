import { offScreen } from "@/ui/ModuleOff";
import { currentUserId } from "@/db/server";
import { frameData } from "@/ui/load";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { pairingRequestOf, type FlowParams } from "@/domain/pairing";
import { ApprovePairing } from "../ConnectActions";
export const dynamic = "force-dynamic";

// Pair the CLI (T-CH01-02; spec REQ-CH-03, REQ-CH-06; ADR-017 points 2, 4 and 5): `cyberos login` opens this address with the
// flow's values (RFC 6749 section 4.1.1, RFC 7636, RFC 8252). The signed-in person sees which device asks and where the code goes,
// and approves in this browser session; the approval is session-only. A signed-out person gets the sign-in screen: after the
// sign-in, they open the address that the CLI printed again. The page checks the values as /connect/authorize does, so it never
// offers an approval that the route refuses. A request that is not valid is the page's state when it loads, not the result of an
// action, so it has no live region (the shared announce regions are for action results).
export default async function PairCliPage({ searchParams }: { searchParams?: Promise<FlowParams> }) {
  const moduleOff = await offScreen("/connect/cli"); if (moduleOff) return moduleOff;   // the module gate; the core's screen is never off
  if (!(await currentUserId())) return <Gate state="signed-out" />;
  const frame = await frameData();
  const r = pairingRequestOf((await searchParams) ?? {});
  return (
    <Shell frame={frame}>
      <h1>Pair the CLI</h1>
      <p data-purpose>The CyberOS CLI on a device asks for a credential that acts with your rights for at most 90 days. It can never approve anything for you. You approve only in the browser, when you are signed in.</p>
      {"invalid" in r ? <p data-refusal="pairing_request_invalid">This pairing request is not valid: {r.invalid}. Run <code>cyberos login</code> again.</p> : (
        <Panel title="Approve a pairing you started">
          <p>Device: <strong>{r.deviceLabel}</strong>. The one-time code goes to <code>{new URL(r.redirectUri).host}</code> on this device.</p>
          <p>If you did not run <code>cyberos login</code> just now, close this page.</p>
          <ApprovePairing request={r} />
        </Panel>)}
    </Shell>
  );
}
