// GET /api/v1/god/record/export — the GOD record export (`god-record`, the core's; spec SPEC v0.18 §26 REQ-GOD-07, REQ-GOD-08;
// ADR-016 points 5 and 6; T-GOD02-06; migration 0150), for the organization owner and every current GOD holder: every entry as
// stored, its chain digests included, and a manifest recording the record's head and the check of the chain against the argument read
// outside the database (the anchor: the newest backup's head in the Blob store, or a confirmed restore entry's; none without the Blob
// token; every backup held against the record; the warnings, which the check echoes, review round 2 M-A), naming the first entry
// that does not match. Anyone else 403 `[god:not_god_holder]`, checked before the anchor is read, so
// a refused caller causes no read of the store (security review S2). The store is read afresh on every export (no cache), so the
// manifest's check is against the newest backup at that time. Nothing is stored: it reads.
import { NextResponse } from "next/server";
import { runtimeEnv } from "@/config/installation";
import { transitionClient } from "@/db/server";
import { mirrorConfigured, vercelBlobExportStore } from "@/db/mirrorStores";
import { exportGodRecord, godAnchor, requireGodRecordExportRight } from "@/ops/godRecord";
import { headIdentity } from "@/ops/journal";
import { actor, handle } from "../../../../_lib";

export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor();
  const db = transitionClient();
  await requireGodRecordExportRight(db, actorId);   // the right first, the anchor only after it (S2)
  const configured = mirrorConfigured();
  const anchor = await godAnchor(db, configured ? vercelBlobExportStore() : null, configured ? headIdentity(runtimeEnv("NEXT_PUBLIC_SUPABASE_URL")) : null);
  const r = await exportGodRecord(db, { actorId, anchor });
  return NextResponse.json(r, { headers: { "content-disposition": `attachment; filename="god-record-${r.export_id}.json"`, "cache-control": "no-store" } });
});
