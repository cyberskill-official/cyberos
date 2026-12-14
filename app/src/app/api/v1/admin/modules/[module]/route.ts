// PUT /api/v1/admin/modules/:module {state, requestId} — S switches a module on or off (spec REQ-MOD-03, AC-MOD-02; ADR-014 point 2):
// each change one history row with actor and time; an unchanged state answers unchanged and writes nothing. The answer names the
// state the server holds after the call, which the Modules tab shows. Anyone but S is refused 403 with reason module:not_owner; a module
// that is not switchable (the core, an unknown id) 404; a state other than on or off 422 (set_module_state, migration 0143).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { setModuleState } from "@/domain/modules";
import { actor, handle, json } from "../../../../_lib";

export const PUT = (req: Request, ctx: { params: Promise<{ module: string }> }) => handle(req, async () => {
  const { module } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await setModuleState(transitionClient(), { module, state: b.state, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
