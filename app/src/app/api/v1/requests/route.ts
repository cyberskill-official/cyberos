// The requests of the approval inbox (spec REQ-INB-01, REQ-INB-04; ADR-019 point 2; T-AGT01-02).
// GET /api/v1/requests: 200 {inbox, raised}. The inbox holds each request who_grants names the actor for. `raised` holds the
// requests the actor raised. Each request has its subject, both outcomes and its derived state. Anyone else's request is in
// neither list.
// - The inbox of a current GOD holder also holds each request that S grants, other than a GOD act request (D-083). `as_holder` is
//   then true. `holder_may_grant` is false only when S raised the request and its kind has no act of its own. It does not say that a
//   direct grant succeeds: a gate kind is granted on its own screen, an agent holder grants by a GOD act, and the state must be
//   pending.
// POST /api/v1/requests {kind, projectId?, subject, reason, ifGranted, ifDeclined, requestId}: an admitted person or a current
// agent account raises a request. 200 {status: raised, request, made_stale}.
// - A request that names a project needs a current member of it. Else 404.
// - For a gate, acceptance or GOD act request, the project is the subject's. Only a party to a GOD act raises a request on it.
// - A new dangerous_merge request makes each earlier pending one that the same raiser raised for the same repository and pull
//   request stale (DEC-456 Q2; revision v0.27.4, DEC-459 (1)). A new approved_text_change request makes each earlier pending one
//   that the same raiser raised for the same project (or no project) and path stale (revision v0.27.4 Q5). `made_stale` counts
//   them.
// - 403 `agent:request_own_grant` when the rule names the raiser as the person who grants the request. No request is written
//   (revision v0.27.4, DEC-459 (2)).
// - 422 `core:input_shape` for a kind or a subject of the wrong shape. 404 when the subject's record does not exist.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../_lib";
import { raiseRequest, requestsView } from "./_inbox";

const text = (v: unknown, name: string): string => {
  if (typeof v !== "string") throw new DomainError("UNPROCESSABLE", `${name} must be text`);
  return v;
};

export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor();
  return NextResponse.json(await requestsView(transitionClient(), { actorId }), { headers: { "cache-control": "no-store" } });
});

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await raiseRequest(transitionClient(), {
    kind: text(b.kind, "kind"), projectId: b.projectId == null ? null : requireUuid(b.projectId, "projectId"), subject: b.subject,
    reason: text(b.reason, "reason"), ifGranted: text(b.ifGranted, "ifGranted"), ifDeclined: text(b.ifDeclined, "ifDeclined"),
    actorId, requestId: requireUuid(b.requestId, "requestId"),
  }));
});
