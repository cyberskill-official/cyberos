// Role GOD and recorded overrides (T-GOD-01; baseline v0.2 D-026, constitution v0.2 C-05a/C-32, spec v0.2 REQ-ACC-05,
// REQ-J05-04, AC-34/35). Every write is a transition function in migration 0013; this module carries no authority.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";

/** Closed list of overridable PROCESS rules (C-32). Mirrors override_rules() in the database, which is the authority. */
export const OVERRIDE_RULES = ["C-10", "C-11", "C-12", "C-26", "C-06-membership"] as const;
export type OverrideRule = (typeof OVERRIDE_RULES)[number];
/** The rules each gate honours (REQ-J05-09): the literal lists gate1_approve and gate2_accept pass to gate_override_rule, mirrored
 *  once here (tests/value_sets.test.ts reads both functions and fails when they differ). The other rules of the closed list are
 *  recorded by direct request and honoured by no gate. */
export const GATE1_OVERRIDE_RULES = ["C-10", "C-11"] as const satisfies readonly OverrideRule[];
export const GATE2_OVERRIDE_RULES = ["C-11", "C-12"] as const satisfies readonly OverrideRule[];
/** The rules the gate of a subject kind honours: Gate 1 for a revision, Gate 2 for a delivery version; none for anything else. */
export const gateRules = (kind: string | undefined): readonly string[] =>
  kind === "revision" ? GATE1_OVERRIDE_RULES : kind === "delivery" ? GATE2_OVERRIDE_RULES : [];

export function requireRule(v: unknown): OverrideRule {
  if (typeof v !== "string" || !(OVERRIDE_RULES as readonly string[]).includes(v))
    throw new DomainError("UNPROCESSABLE", `rule must be one of ${OVERRIDE_RULES.join(", ")} (integrity rules are never overridable, C-32)`);
  return v as OverrideRule;
}

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

export const grantGod = (db: SupabaseClient, a: { userId: string; actorId: string; requestId: string }) =>
  call<{ status: "granted" | "unchanged"; user_id: string; holder_id?: string }>(db, "grant_god", { p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

export const revokeGod = (db: SupabaseClient, a: { userId: string; actorId: string; requestId: string }) =>
  call<{ status: "revoked" | "unchanged"; user_id: string }>(db, "revoke_god", { p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

export const recordOverride = (db: SupabaseClient, a: { projectId: string; rule: OverrideRule; subjectKind: "revision" | "delivery"; subjectId: string; subjectSha256: string; rationale: string; actorId: string; requestId: string }) =>
  call<{ status: "recorded"; override_id: string; rule_id: string; subject_kind: string; subject_id: string; subject_sha256: string; actor_id: string }>(db, "record_override",
    { p_project: a.projectId, p_rule: a.rule, p_subject_kind: a.subjectKind, p_subject_id: a.subjectId, p_subject_sha256: a.subjectSha256, p_rationale: a.rationale, p_actor: a.actorId, p_request_id: a.requestId });
