// Source governance records (spec §11; AC-31..33): coverage inventory, generation contracts, run manifests, proofs.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import type { ProofVerdict } from "./valueSets";
async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
// Exported so tests/value_sets.test.ts can pin each list to the database's check constraint (DEC-248 clause 1).
export const CLASSES = ["governing-input", "generated", "transitional", "excluded", "external-dependency"] as const;
export const ELIG = ["eligible", "ineligible", "retired", "unavailable"] as const;
export const KINDS = ["clean-regeneration", "repair", "handoff", "expansion"] as const;
/** Why Gate 2 counts no proof of a run (proof_contract_refusal, migration 0266, tested equal; REQ-SRC-09, REQ-J05-08): what is wrong
 *  with the run's generation contract, in the words of the delivery page. */
export const PROOF_CONTRACT_REFUSALS = {
  not_frozen: "its generation contract is not a frozen contract of this project",
  other_revision: "its generation contract is not for the revision that this version implements",
  not_approved: "its generation contract was not approved by the project approver of that time",
} as const;
export type ProofContractRefusal = keyof typeof PROOF_CONTRACT_REFUSALS;
export function oneOf<T extends string>(v: unknown, set: readonly T[], name: string): T {
  if (typeof v !== "string" || !(set as readonly string[]).includes(v)) throw new DomainError("UNPROCESSABLE", `${name} must be one of ${set.join(", ")}`);
  return v as T;
}
export const classification = (v: unknown) => oneOf(v, CLASSES, "classification");
export const eligibility = (v: unknown) => oneOf(v ?? "eligible", ELIG, "eligibility");
export const runKind = (v: unknown) => oneOf(v, KINDS, "kind");
export function obj(v: unknown, name: string, fallback?: Record<string, unknown>): Record<string, unknown> {
  if (v == null && fallback) return fallback;
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new DomainError("UNPROCESSABLE", `${name} must be an object`);
  return v as Record<string, unknown>;
}
export function arr(v: unknown, name: string, fallback?: unknown[]): unknown[] {
  if (v == null && fallback) return fallback;
  if (!Array.isArray(v)) throw new DomainError("UNPROCESSABLE", `${name} must be an array`);
  return v;
}

export const recordCoverageUnit = (db: SupabaseClient, a: { projectId: string; unit: string; classification: string; rationale: string; provenance: Record<string, unknown>; eligibility: string; actorId: string; requestId: string }) =>
  call<{ status: "recorded"; coverage_unit_id: string }>(db, "record_coverage_unit", { p_project: a.projectId, p_unit: a.unit, p_classification: a.classification, p_rationale: a.rationale, p_provenance: a.provenance, p_eligibility: a.eligibility, p_actor: a.actorId, p_request_id: a.requestId });
export const coverageInventory = (db: SupabaseClient, projectId: string, actorId: string) => call<unknown[]>(db, "coverage_inventory", { p_project: projectId, p_actor: actorId });
export const createGenerationContract = (db: SupabaseClient, a: { projectId: string; revisionId: string | null; name: string; recipeSha256: string; allowedInputs: unknown[]; dependencyPins: Record<string, unknown>; profileBounds: Record<string, unknown>; declaredNetwork: unknown[]; decidingChecks: unknown[]; actorId: string; requestId: string }) =>
  call<{ status: "frozen"; contract_id: string; version: number; contract_sha256: string }>(db, "create_generation_contract", { p_project: a.projectId, p_revision: a.revisionId, p_name: a.name, p_recipe_sha256: a.recipeSha256, p_allowed_inputs: a.allowedInputs, p_dependency_pins: a.dependencyPins, p_profile_bounds: a.profileBounds, p_declared_network: a.declaredNetwork, p_deciding_checks: a.decidingChecks, p_actor: a.actorId, p_request_id: a.requestId });
export const recordRunManifest = (db: SupabaseClient, a: Record<string, unknown> & { actorId: string; requestId: string }) =>
  call<{ status: "recorded"; run_manifest_id: string; all_checks_passed: boolean }>(db, "record_run_manifest", { p_contract: a.contractId, p_contract_sha256: a.contractSha256, p_kind: a.kind, p_source_hashes: a.sourceHashes, p_task_scope: a.taskScope, p_actual_inputs: a.actualInputs, p_toolchain: a.toolchain, p_recipe_command: a.recipeCommand, p_environment_ref: a.environmentRef, p_agent_observed: a.agentObserved, p_output_commit: a.outputCommit, p_output_hashes: a.outputHashes, p_results: a.results, p_unknown_metadata: a.unknownMetadata, p_isolation: a.isolationObservations, p_actor: a.actorId, p_request_id: a.requestId });
export const recordProof = (db: SupabaseClient, a: { runId: string; verdict: ProofVerdict; notes: string | null; units: string[]; actorId: string; requestId: string }) =>
  call<{ status: ProofVerdict; proof_id: string }>(db, "record_proof", { p_run: a.runId, p_verdict: a.verdict, p_notes: a.notes, p_units: a.units, p_actor: a.actorId, p_request_id: a.requestId });
