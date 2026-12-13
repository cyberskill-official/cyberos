// GET /api/v1/god/subjects/:kind/:id - the exact subject's digest, which a GOD act names when it is proposed (spec SPEC v0.18
// REQ-GOD-04, REQ-GOD-05; T-GOD02-03): for a current GOD holder only, the digest and nothing of the record. A record is named by its
// id, the value of its table's primary key of any type, a key of more than one column as one JSON object of those columns, URL-encoded
// (T-GOD03-04); the answer's subject_id is that id in its canonical form; the installation (its fixed id) by the operation and its arguments as the act names them, `?operation=` and `?args=` (JSON),
// its digest that of the operation's input; a job route by its path, URL-encoded as the id (T-GOD02-04d, revision v0.26.6). For
// queue_inference the answer also has needs_attestation, true when the job needs an attested workstation (T-GOD02-05). 403
// `not_god_holder` for anyone else; 404 for no such record or job route; 422 for a kind a GOD act does not name, or the
// installation without an operation on it.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { GOD_JOB_ROUTE_KIND } from "@/domain/god";
import { godSubjectDigest } from "@/domain/godActs";
import { actor, handle } from "../../../../../_lib";

type Ctx = { params: Promise<{ kind: string; id: string }> };

function argsOf(v: string | null): Record<string, unknown> | undefined {
  if (v === null) return undefined;
  let a: unknown;
  try { a = JSON.parse(v); } catch { throw new DomainError("UNPROCESSABLE", "args must be a JSON object"); }
  if (typeof a !== "object" || a === null || Array.isArray(a)) throw new DomainError("UNPROCESSABLE", "args must be a JSON object");
  return a as Record<string, unknown>;
}

export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const { kind, id } = await ctx.params; const q = new URL(req.url).searchParams;
  if (kind === GOD_JOB_ROUTE_KIND) {
    return NextResponse.json(await godSubjectDigest(transitionClient(), { kind, id, actorId }), { headers: { "cache-control": "no-store" } });
  }
  const operation = q.get("operation") ?? undefined;
  return NextResponse.json(await godSubjectDigest(transitionClient(), { kind, id, actorId, operation, args: argsOf(q.get("args")) }),
    { headers: { "cache-control": "no-store" } });
});
