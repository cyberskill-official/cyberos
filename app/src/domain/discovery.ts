// Guided discovery (REQ-J02-01/02/05; AC-04). All writes are transition functions; AI is optional and absent in
// this wave (cap USD 0, no profile enabled) — the manual path is the whole path for now.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import type { SaveResult } from "./drafts";
import { ASSUMPTION_SET_STATUSES, inSet, type AssumptionSetStatus, type Source } from "./valueSets";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
export type { Source };
// Members file discovery records as manual: source "ai" belongs to the connector's proposals (DEC-094; questions and assumptions
// by the choice of PRG-486). The route passes "ai" through and maps anything else to "manual"; the refusal of "ai" is the
// transition function's alone (migration 0035), after its replay check, so a retried request already stored returns its
// stored response instead of 422 (agent review on PR #262, finding 2).
export function requireSource(v: unknown): Source { return v === "ai" ? "ai" : "manual"; }

export type CurrentQuestion = {
  question: { question_id: string; seq: number; text: string; source: Source } | null;
  remaining_open: number;
  assumptions: Array<{ id: string; text: string; status: "visible" | "confirmed"; source: Source }>;
  history: HistoryItem[];   // answered questions and retracted assumptions, oldest first (REQ-J02-06, AC-48; migration 0085)
};
// `at`: the answer's time, or the retraction's; null only for an assumption retracted before 0085 with no logged retraction.
export type HistoryItem =
  | { kind: "answered"; question_id: string; seq: number; question: string; answer: string; source: Source; at: string }
  | { kind: "retracted"; id: string; text: string; source: Source; at: string | null };

/** The statuses of a proposal, declared once (DEC-248 (1), plan §14; tests/value_sets.test.ts pins them to proposals_status_check).
 *  The open ones are still to act on: listed on the discovery screen and in the resume view (REQ-J02-07). */
export const PROPOSAL_STATUSES = ["proposed", "applied", "conflicted", "discarded"] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];
export const OPEN_PROPOSAL_STATUSES = ["proposed", "conflicted"] as const satisfies readonly ProposalStatus[];
export type OpenProposalStatus = (typeof OPEN_PROPOSAL_STATUSES)[number];

export const startConversation = (db: SupabaseClient, a: { projectId: string; draftId: string; intent: string; actorId: string; requestId: string }) =>
  call<{ status: "started"; conversation_id: string }>(db, "start_conversation", { p_project: a.projectId, p_draft: a.draftId, p_intent: a.intent, p_actor: a.actorId, p_request_id: a.requestId });
export const askQuestion = (db: SupabaseClient, a: { conversationId: string; text: string; source: Source; actorId: string; requestId: string }) =>
  call<{ status: "queued"; question_id: string; seq: number }>(db, "ask_question", { p_conversation: a.conversationId, p_text: a.text, p_source: a.source, p_actor: a.actorId, p_request_id: a.requestId });
export const currentQuestion = (db: SupabaseClient, conversationId: string, actorId: string) =>
  call<CurrentQuestion>(db, "current_question", { p_conversation: conversationId, p_actor: actorId });
export const answerQuestion = (db: SupabaseClient, a: { questionId: string; text: string; actorId: string; requestId: string }) =>
  call<{ status: "answered" }>(db, "answer_question", { p_question: a.questionId, p_text: a.text, p_actor: a.actorId, p_request_id: a.requestId });
export const recordAssumption = (db: SupabaseClient, a: { conversationId: string; text: string; source: Source; actorId: string; requestId: string }) =>
  call<{ status: "recorded"; assumption_id: string }>(db, "record_assumption", { p_conversation: a.conversationId, p_text: a.text, p_source: a.source, p_actor: a.actorId, p_request_id: a.requestId });
export const setAssumptionStatus = (db: SupabaseClient, a: { assumptionId: string; status: AssumptionSetStatus; actorId: string; requestId: string }) =>
  call<{ status: string }>(db, "set_assumption_status", { p_assumption: a.assumptionId, p_status: a.status, p_actor: a.actorId, p_request_id: a.requestId });
export const propose = (db: SupabaseClient, a: { conversationId: string; baseVersion: number; content: Record<string, unknown>; source: Source; actorId: string; requestId: string }) =>
  call<{ status: "proposed"; proposal_id: string }>(db, "propose", { p_conversation: a.conversationId, p_base_version: a.baseVersion, p_content: a.content, p_source: a.source, p_actor: a.actorId, p_request_id: a.requestId });
export const applyProposal = (db: SupabaseClient, a: { proposalId: string; content: Record<string, unknown> | null; actorId: string; requestId: string }) =>
  call<{ proposal_id: string; proposal_status: Extract<ProposalStatus, "applied" | "conflicted"> } & SaveResult>(db, "apply_proposal", { p_proposal: a.proposalId, p_content: a.content, p_actor: a.actorId, p_request_id: a.requestId });
// A proposed or conflicted proposal ends discarded, who and when stored on it; its content stays, no draft changes (REQ-J02-07, 0106).
export const discardProposal = (db: SupabaseClient, a: { proposalId: string; actorId: string; requestId: string }) =>
  call<{ status: "discarded"; proposal_id: string }>(db, "discard_proposal", { p_proposal: a.proposalId, p_actor: a.actorId, p_request_id: a.requestId });

export function requireStatus(v: unknown): AssumptionSetStatus {
  if (!inSet(ASSUMPTION_SET_STATUSES, v)) throw new DomainError("UNPROCESSABLE", `status must be ${ASSUMPTION_SET_STATUSES.join(" or ")}`);
  return v;
}
