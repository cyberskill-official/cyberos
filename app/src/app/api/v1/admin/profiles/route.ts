// POST /api/v1/admin/profiles {name, runtime, routeClass, modelId, modelDigest?, tier?, evaluationRef, evaluationSha256, evaluatedAt, requestId}
// — S adds a catalog entry with its evaluation record; it starts disabled (T-PLAN03-09; REQ-AI-03, AC-06; 0100). A cloud entry
// (T-KEYS01-04; REQ-KEY-11, AC-75; 0114) sends routeClass "cloud", adapter (a name of the registry, src/domain/providers) and
// endpoint (https:// on the adapter's host) in place of runtime, and estCostUsd, its estimated cost per request in USD above zero, which
// each request on the organization's key reserves against the shared cap (DEC-318, 0121). 201 · 403 unless S · 409 name taken ·
// 422 bad body, no evaluation record, or a cloud entry's adapter_unknown, endpoint_not_https, endpoint_wrong_host or
// estimate_required. The message leads with its GOD code (T-GOD02-04b, migration god_core_guards): a cloud entry's code follows
// `[core:input_shape]` and its sentence; a refused value the table could store answers its rule code, `core:<code>`, as the reason.
// It is an approval route (modules.ts approvals; REQ-CH-06, DEC-592; T-CH01-07): the reader refuses any bearer 403
// `[channel:approval_needs_session]`, and add_catalog_profile refuses each channel but the session again.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { addCatalogProfile } from "@/domain/inference";
import { actor, handle, json } from "../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await addCatalogProfile(transitionClient(), b, actorId, requireUuid(b.requestId, "requestId")), { status: 201 });
});
