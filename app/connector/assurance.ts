// Local-route classification and assurance-tier labelling (T-AIPORT01-03; plan §4.5 tiers, §4.6; spec REQ-AI-05, REQ-AI-11;
// DEC-019: T2 for protected content, T1 for synthetic fixtures). The connector labels every attempt with the tier it can show:
//   T1 — connector-observed: loopback endpoint; the runtime listener not reachable on any non-loopback address of this machine
//        (actual exposure, not just the configured URL); the runtime's API token enforced where the runtime supports one; the
//        model classified local by the runtime's own metadata; stateless request; no tool fields; tool-call outputs refused.
//   T2 — T1 plus the device's current operator attestation (EVAL-ATTEST-T2) whose configuration digest equals the one observed
//        now. Any drift — runtime version, model, digest, quantization, size, context, num_ctx, instance settings, endpoint —
//        lapses it to T1.
//   T0 — any T1 check failed. T3 (independent verification) is reserved and never claimed here.
// The server re-checks the label against the job's required tier and the attestation (migration 0029).
import { createHash } from "node:crypto";
import { connect } from "node:net";
import { networkInterfaces } from "node:os";
import { effectiveNumCtx, type Detection } from "./adapters.ts";
import type { RuntimeConfig } from "./runtime.ts";

export type Tier = "T0" | "T1" | "T2";
export const tierRank = (t: string) => ({ T0: 0, T1: 1, T2: 2, T3: 3 } as Record<string, number>)[t] ?? -1;
export type Attestation = { id: string; runtime: string; config_sha256: string } | null;
export type Assurance = { tier: Tier; required_tier: string; checks: Record<string, boolean>; failed: string[]; config_sha256: string; attestation_id: string | null; attestation_note: string; local_basis: string };

/** True when something answers on the runtime's port at any non-loopback address of this machine. */
export type ExposureProbe = (port: number) => Promise<{ exposed: boolean; addresses: string[] }>;
export const probeExposure: ExposureProbe = async (port) => {
  const addrs = Object.values(networkInterfaces()).flat().filter((a): a is NonNullable<typeof a> => !!a && !a.internal).map((a) => a.address);
  const open = await Promise.all(addrs.map((host) => new Promise<boolean>((resolve) => {
    const s = connect({ host, port, timeout: 400 });
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("timeout", () => { s.destroy(); resolve(false); });
    s.once("error", () => resolve(false));
  })));
  return { exposed: open.some(Boolean), addresses: addrs.filter((_, i) => open[i]) };
};

/** Canonical JSON: object keys sorted at every depth, so equal configurations hash equal. */
export const canonical = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(canonical).join(",")}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`
  : JSON.stringify(v ?? null);

/** The configuration an attestation is bound to: canonical JSON of what the connector can observe and what it sends, hashed.
 *  Includes the num_ctx actually sent (Ollama) and, where reported, the model file size and the loaded instance's settings
 *  (LM Studio /api/v1/models), so a settings change after attestation lapses it (EVAL-ATTEST-T2 "re-attest on any change"). */
export function configDigest(rt: RuntimeConfig, d: Detection): { config: Record<string, unknown>; sha256: string } {
  const config = {
    context_length: d.context_length, digest: d.digest, endpoint: rt.origin,
    instance_config_sha256: d.instance_config ? createHash("sha256").update(canonical(d.instance_config)).digest("hex") : null,
    model: rt.model, model_size_bytes: d.model_size_bytes ?? null, num_ctx: rt.kind === "ollama" ? effectiveNumCtx(rt, d) : null,
    quantization: d.quantization, runtime: rt.kind, runtime_version: d.runtime_version,
  };
  return { config, sha256: createHash("sha256").update(canonical(config)).digest("hex") };
}

export function assess(rt: RuntimeConfig, d: Detection, exposure: { exposed: boolean }, requiredTier: string, attestation: Attestation): Assurance {
  const checks: Record<string, boolean> = {
    loopback_endpoint: true,                              // enforced by configuration (endpoint.ts)
    listener_not_exposed: !exposure.exposed,
    runtime_auth: d.auth === "enforced" || d.auth === "not_supported",
    model_local: d.model_present && d.model_local,
    stateless_request: true,                              // store:false (LM Studio) / native stateless /api/chat (Ollama)
    no_tool_fields: true,                                 // allow-listed bodies (runtime.ts, adapters.ts)
    tool_outputs_rejected: true,
  };
  const failed = Object.keys(checks).filter((k) => !checks[k]);
  const { sha256 } = configDigest(rt, d);
  let tier: Tier = failed.length ? "T0" : "T1"; let note = "no attestation for this device";
  if (attestation) {
    if (attestation.runtime !== rt.kind) note = `attestation ${attestation.id} is for ${attestation.runtime}`;
    else if (attestation.config_sha256 !== sha256) note = `attestation ${attestation.id} lapsed: configuration changed since attestation`;
    else { note = `attestation ${attestation.id} current`; if (tier === "T1") tier = "T2"; }
  }
  return { tier, required_tier: requiredTier, checks, failed, config_sha256: sha256, attestation_id: tier === "T2" ? attestation!.id : null, attestation_note: note, local_basis: d.local_basis };
}
