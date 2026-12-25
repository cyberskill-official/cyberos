// GET /api/v1/me/turn — the signed-in person's count of waiting items, {count} (spec REQ-DAY-04; ADR-012 point 1; T-DAY01-04): the
// length of My work's *your turn* group, from the same derivation (turnCount over resume_view); 0 for a person not yet admitted; an agent account that is current gets its own count. Read
// only, the person's own data only (no parameter names another person), never cached. 200 · 401 · 500 when a read fails (the frame
// then says the count is not known).
import { NextResponse } from "next/server";
import { turnCountOf } from "@/ui/load";
import { actor, handle } from "../../../_lib";

export const dynamic = "force-dynamic";
export const GET = (req: Request) => handle(req, async () => {
  const count = await turnCountOf(await actor());
  if (count === null) throw new Error("the count could not be read");   // handle(): 500 INTERNAL
  return NextResponse.json({ count }, { headers: { "Cache-Control": "no-store" } });
});
