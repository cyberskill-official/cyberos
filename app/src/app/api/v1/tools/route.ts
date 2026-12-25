// GET /api/v1/tools — the tools the caller may use now (spec REQ-CH-02, REQ-CH-05; ADR-017 point 3; T-CH01-03): each declared tool
// of the core and of each module that is on, which the caller's rights allow: an `owner` tool for the organization owner only, an
// `admitted` tool for an admitted person or a current agent account (REQ-CH-03; ADR-017 point 7; ADR-019 point 1). An agent account
// sees each such tool whether or not it is a member of a project, as a person does; the route refuses a project where it is no
// member. While its runner must not write (ADR-019 point 4), an agent account sees the read tools only, because the reader refuses
// each write of it. Another service identity, and a person who is not admitted, see no tool. The
// entitlement's filter (T-ENT01-01; REQ-ENT-04, AC-CH-03): a module that is not entitled lists no tool, whatever its switch, since
// module_state, the one state function, answers off for it (migration entitlement, module_status), so no second check decides it
// here. Any sign-in reads it: the browser session, a paired credential or an agent's credential.
// `off` names each tool that the caller's rights allow and whose module is off or not entitled, with the refusal that its route
// gives. So the CLI and both MCP forms answer a call of such a tool with the true reason (T-CH01-06, audit CH-6).
// A tool listed gives no right: its route checks again, as for the browser. Never cached. 200 · 401 · 500 when a read fails.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { entitlementMessage } from "@/domain/entitlement";
import { DomainError } from "@/domain/errors";
import { hiddenWhy, MODULES, moduleOffMessage, screenStates, type ModuleEntry, type ToolEntry } from "@/domain/modules";
import { actor, handle, refusalBody } from "../../_lib";

export const dynamic = "force-dynamic";

/** One listed tool: the declaration's fields and the module that declares it. */
export type ListedTool = Omit<ToolEntry, "rights"> & { module: string };
/** A tool that is not open because its module is off or not entitled: the status and the body of its route's refusal. */
export type OffTool = { name: string; status: number; refusal: Record<string, unknown> };

export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor();
  const db = transitionClient();
  const switchable = MODULES.filter((m) => m.switchable).map((m) => m.id);
  const [states, admitted, owner, agent, runner] = await Promise.all([
    screenStates(db, switchable),
    db.rpc("is_admitted", { p_user: actorId }),
    db.rpc("is_org_admin", { p_user: actorId }),
    db.rpc("agent_account_current", { p_user: actorId }),
    db.rpc("runner_write_check", { p_actor: actorId }),
  ]);
  // Fail closed (DEC-248 clause 2). If a state or a right of the caller is not read, the answer is a 500. The list never guesses.
  const mayWrite = (runner.data as { may_write?: unknown } | null)?.may_write;   // true for a caller that has no runner
  if (admitted.error || owner.error || agent.error || runner.error || typeof admitted.data !== "boolean" || typeof owner.data !== "boolean"
    || typeof agent.data !== "boolean" || typeof mayWrite !== "boolean") throw new Error("the caller's rights could not be read");
  const on = (m: ModuleEntry) => !m.switchable || states[m.id] === "on";
  const allowed = (t: ToolEntry) => (t.kind === "read" || mayWrite)
    && (t.rights === "admitted" ? admitted.data === true || agent.data === true : admitted.data === true && owner.data === true);
  const tools: ListedTool[] = MODULES.filter(on).flatMap((m) => (m.tools ?? []).filter(allowed)
    .map(({ name, kind, method, route, summary, inputSchema }) => ({ name, module: m.id, kind, method, route, summary, inputSchema })));
  const off: OffTool[] = MODULES.flatMap((m) => {
    const why = m.switchable ? hiddenWhy(states, m)?.why : undefined;
    if (!why) return [];
    if (why === "unread") throw new Error("a module's state could not be read");   // a 500, as for a right: never a list without the tools of that module
    const e = new DomainError("UNPROCESSABLE", why === "off" ? moduleOffMessage(m) : entitlementMessage(m, why));
    return (m.tools ?? []).filter(allowed).map((t) => ({ name: t.name, status: e.status, refusal: refusalBody(e) }));
  });
  return NextResponse.json({ tools, off }, { headers: { "cache-control": "no-store" } });
});
