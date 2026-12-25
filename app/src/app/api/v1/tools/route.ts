// GET /api/v1/tools — the tools the caller may use now (spec REQ-CH-02, REQ-CH-05; ADR-017 point 3; T-CH01-03): each declared tool
// of the core and of each module that is on, which the caller's rights allow: an `owner` tool for the organization owner only, an
// `admitted` tool for an admitted person, an `admitted_or_agent` tool for an agent account with a current credential too. Any other
// caller who is not admitted sees no tool. The entitlement's filter (T-ENT01-01; REQ-ENT-04, AC-CH-03): a module that is not entitled
// lists no tool, whatever its switch, since module_state, the one state function, answers off for it (migration entitlement,
// module_status), so no second check decides it here. Any sign-in reads it: the browser session, a paired credential or an agent's
// credential.
// A tool listed gives no right: its route checks again, as for the browser. Never cached. 200 · 401 · 500 when a read fails.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { MODULES, moduleStates, type ModuleEntry, type ToolEntry } from "@/domain/modules";
import { actor, handle } from "../../_lib";

export const dynamic = "force-dynamic";

/** One listed tool: the declaration's fields and the module that declares it. */
export type ListedTool = Omit<ToolEntry, "rights"> & { module: string };

export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor();
  const db = transitionClient();
  const switchable = MODULES.filter((m) => m.switchable).map((m) => m.id);
  const [states, admitted, owner, agent] = await Promise.all([
    moduleStates(db, switchable),
    db.rpc("is_admitted", { p_user: actorId }),
    db.rpc("is_org_admin", { p_user: actorId }),
    db.rpc("agent_account_current", { p_user: actorId }),
  ]);
  // Fail closed (DEC-248 clause 2). If a state, the admission or the owner's role is not read, the answer is a 500. The list never guesses.
  if ([admitted, owner, agent].some((r) => r.error || typeof r.data !== "boolean")) throw new Error("the caller's rights could not be read");
  if (switchable.some((id) => states[id] === null)) throw new Error("a module's state could not be read");
  const on = (m: ModuleEntry) => !m.switchable || states[m.id] === "on";
  const allowed = (t: ToolEntry) => (admitted.data === true && (t.rights === "admitted" || (t.rights === "owner" && owner.data === true)))
    || (t.rights === "admitted_or_agent" && (admitted.data === true || agent.data === true));
  const tools: ListedTool[] = MODULES.filter(on).flatMap((m) => (m.tools ?? []).filter(allowed)
    .map(({ name, kind, method, route, summary, inputSchema }) => ({ name, module: m.id, kind, method, route, summary, inputSchema })));
  return NextResponse.json({ tools }, { headers: { "cache-control": "no-store" } });
});
