// POST — a generation run manifest (REQ-SRC-06). 422 on mismatched contract digest, undeclared inputs, replaced checks or missing output hashes.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireText, requireUuid } from "@/domain/membership";
import { requireSha } from "@/domain/packages";
import { arr, obj, recordRunManifest, runKind } from "@/domain/source";
import { actor, handle, json } from "../../_lib";
export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await recordRunManifest(transitionClient(), { contractId: requireUuid(b.contractId, "contractId"), contractSha256: requireSha(b.contractSha256, "contractSha256"), kind: runKind(b.kind),
    sourceHashes: obj(b.sourceHashes, "sourceHashes"), taskScope: obj(b.taskScope, "taskScope"), actualInputs: arr(b.actualInputs, "actualInputs"), toolchain: obj(b.toolchain, "toolchain"), recipeCommand: requireText(b.recipeCommand, "recipeCommand", 2000), environmentRef: requireText(b.environmentRef, "environmentRef", 500),
    agentObserved: obj(b.agentObserved, "agentObserved", {}), outputCommit: typeof b.outputCommit === "string" ? b.outputCommit : null, outputHashes: obj(b.outputHashes, "outputHashes"), results: arr(b.results, "results"), unknownMetadata: arr(b.unknownMetadata, "unknownMetadata", []), isolationObservations: arr(b.isolationObservations, "isolationObservations", []), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
