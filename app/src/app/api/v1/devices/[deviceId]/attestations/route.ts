// POST {runtime, configSha256, statements, expiresAt?, requestId} — the device owner records the T2 operator attestation
// (EVAL-ATTEST-T2; plan §4.5; migration 0029): every statement for the runtime affirmed, bound to the configuration digest
// printed by `npm run connector -- inspect`. Supersedes the device's previous attestation; valid at most 30 days (DEC-083, 0031).
// 200 attested · 401 · 403 device revoked / not admitted · 404 not the owner's device · 422 statement or digest.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { recordAttestation } from "@/domain/connector";
import { DomainError } from "@/domain/errors";
import { requireText, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ deviceId: string }> }) => handle(req, async () => {
  const { deviceId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  if (!b.statements || typeof b.statements !== "object" || Array.isArray(b.statements)) throw new DomainError("UNPROCESSABLE", "statements must be an object");
  const expiresAt = b.expiresAt == null ? null : requireText(b.expiresAt, "expiresAt", 40);
  return NextResponse.json(await recordAttestation(transitionClient(), {
    deviceId: requireUuid(deviceId, "deviceId"), runtime: requireText(b.runtime, "runtime", 20), configSha256: requireText(b.configSha256, "configSha256", 64),
    statements: b.statements as Record<string, unknown>, expiresAt, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
