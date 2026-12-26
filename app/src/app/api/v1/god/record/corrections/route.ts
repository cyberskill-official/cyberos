// POST /api/v1/god/record/corrections {seq, reason, fields?, requestId}: the organization owner (S) records a correction of a GOD
// record entry (spec REQ-GOD-06; ADR-016 point 5; revision v0.26.8, T-GOD02-09). The correction is one new entry that cites entry
// `seq`. It carries only the corrected fields and S's reason as its statement. The fields are holder_id, holder_kind, granter_id,
// operation, rule_codes, subject_kind, subject_id, subject_sha256 and before_sha256. The corrected entry does not change. A
// correction cannot clear a column: say a cleared value in the reason.
// Answers: 201 {status: recorded, entry_seq, cites_seq, fields}. 403 `not_corrector` for anyone but S, unless a GOD act names it.
// 404 for an entry that does not exist. 422 for a field that is not one of these, a field not of its shape, or a reason that is not
// 1 to 20000 characters. 503 during a maintenance window. The refusal of a paired credential and of an agent account's credential
// (god:session_only) is T-CH01-01's (task row part 8).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { correctGodEntry, correctionFields } from "@/domain/godActs";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  if (typeof b.seq !== "number" || !Number.isSafeInteger(b.seq) || b.seq < 1) throw new DomainError("UNPROCESSABLE", "seq must name an entry of the record by its number");
  if (typeof b.reason !== "string") throw new DomainError("UNPROCESSABLE", "reason must give the reason for the correction");
  const r = await correctGodEntry(transitionClient(), { seq: b.seq, reason: b.reason, fields: correctionFields(b.fields), actorId,
    requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
