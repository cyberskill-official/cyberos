// POST /api/v1/inference/requests {conversationId, profileId?, operation?, promptVersion?, requestId}
// Composes and captures the neutral request server-side; 202 queued · 423 profile unavailable · 402 cap (USD 0 → any paid profile refused).
// 423 with the status `ended`: the request was created, and its job ended in the same call (REQ-AI-13).
// The response always carries the captured request so the user can inspect exactly what would be sent (REQ-J02-03).
// A queued request on a cloud profile (REQ-KEY-11; T-KEYS01-04) is sent by the server after this answer (Next.js `after`), claimed
// just before sending and never handed to a workstation; one this send misses is left to the cron sweep (/api/v1/cron/inference).
// Without a key-encryption key it is refused in this answer: 423 `sdd:key_unavailable` (REQ-KEY-07).
import { after, NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { createInferenceRequest, inferenceHttpStatus } from "@/domain/inference";
import { requireUuid } from "@/domain/membership";
import { answerWithoutKeks, chosenKey, sendCloudJob } from "@/domain/providers";
import { actor, handle, json } from "../../../_lib";

export const maxDuration = 300;   // SEND_ROUTE_MAX_DURATION_S (src/domain/providers): the send after the answer runs within it (ADR-010 point 5)

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await answerWithoutKeks(transitionClient(), await createInferenceRequest(transitionClient(), {
    conversationId: requireUuid(b.conversationId, "conversationId"),
    profileId: b.profileId == null ? null : requireUuid(b.profileId, "profileId"),
    operation: typeof b.operation === "string" ? b.operation : "discovery.propose",
    promptVersion: typeof b.promptVersion === "string" ? b.promptVersion : "gen-draft-v1",
    actorId, requestId: requireUuid(b.requestId, "requestId") }));
  if (r.status === "queued" && (r.request.profile as { route_class?: unknown } | null)?.route_class === "cloud") {
    after(async () => {
      try { await sendCloudJob(transitionClient(), r.job_id, { resolveKey: chosenKey(transitionClient()) }); }
      catch (e) { console.error("cloud send", r.job_id, e instanceof Error ? e.name : "error"); }   // the sweep sends it again; no provider or key text
    });
  }
  return NextResponse.json(r, { status: inferenceHttpStatus(r), headers: { "cache-control": "no-store" } });
});
