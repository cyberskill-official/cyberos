// The runner contract on the server (T-RUN01-01; spec SPEC v0.23 §31 REQ-RUN-01 to REQ-RUN-08; ADR-019 point 4; migration runners).
// Every check is the database function's. runner_refusal decides whether a runner may claim. runner_write_refusal decides whether
// it may write. runner_state and work_item_state give the derived states. set_runner and clear_runner_stop refuse every channel
// but the session. This file only shapes the calls. Security-sensitive (access rules and spending).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentCode, RunnerRefusal, RunnerSpendRefusedCause, RunnerState, WorkItemState } from "@/domain/agents";
import { fromPostgres } from "@/domain/errors";

/** A runner as runner_json gives it. `state` is runner_state. `refusal` is runner_refusal: it is null when the runner may claim.
 *  `write_refusal` is runner_write_refusal: it is null when the runner may write. `write_refusals` lists each write refusal that
 *  holds now, in the order of runner_write_refusals (migration 0208); `write_refusal` is its first.
 *  `current_work` lists only the work items that the reader reads. */
export type Runner = {
  id: string; agent_account: string; agent_account_name: string | null; name: string;
  profile_id: string | null; profile_name: string | null; profile_enabled: boolean;
  daily_cap_usd: number | null; monthly_cap_usd: number | null; profile_limit_confirmed_at: string | null;
  stop_set_at: string | null; stop_set_by: string | null; last_seen_at: string | null;
  /** Whether the runner was heard from in the last 15 minutes (runner_heard_from, migration 0210; REQ-RUN-05). The heartbeat sets
   *  last_seen_at in every state, so the screens show "not heard from" also beside the state paused at a cap or stopped. */
  heard_from: boolean;
  state: RunnerState; refusal: `agent:${RunnerRefusal}` | null; write_refusal: `agent:${RunnerRefusal}` | null;
  write_refusals: `agent:${RunnerRefusal}`[];
  /** Whether the daily cap and the monthly cap are reached now (runner_caps_reached, migration 0209). The runner reads the period
   *  of its spending request from it. */
  caps_reached: { day: boolean; month: boolean };
  spending: { day: string; month: string; day_usd: number; month_usd: number; day_allowance_usd: number; month_allowance_usd: number;
    daily_cap_usd: number | null; monthly_cap_usd: number | null };
  current_work: { id: string; project_id: string; task_ref: string; state: WorkItemState; light: boolean; lease_until: string }[];
  /** The refused spending reports of the UTC month (runner_spend_refused): they do not count, and each reader of the runner sees them. */
  refused_spend: { month_count: number; month_usd: number; last_at: string | null };
};
type Named = { id: string; name: string };
/** `agent_accounts` and `profiles` are for S's form, empty for anyone else. `projects` are those where the actor makes work items. */
export type RunnersView = { runners: Runner[]; can_set_runners: boolean; agent_accounts: Named[]; profiles: (Named & { enabled: boolean })[];
  projects: (Named & { agent_accounts: Named[] })[]; silent_minutes: number; lease_minutes: number };
/** A work item as work_item_json gives it. `state` is work_item_state: a held item whose lease ended reads `queued`. */
export type WorkItem = {
  id: string; project_id: string; agent_account: string; agent_account_name: string | null; repository: string; base_branch: string;
  task_ref: string; instructions: string; light: boolean; state: WorkItemState; claimed_by: string | null; lease_until: string | null;
  progress: string | null; created_by: string; created_at: string; updated_at: string; closed_by: string | null;
};
type Answer = { status: string; runner?: Runner; work_item?: WorkItem; may_write?: boolean; refusal?: `agent:${AgentCode}` | null;
  /** A refused spending report only: why it does not count (runner_spend_refused.cause). */
  cause?: RunnerSpendRefusedCause };

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

export const runnersView = (db: SupabaseClient, a: { actorId: string }) => call<RunnersView>(db, "runners_view", { p_actor: a.actorId });

/** An approval (REQ-CH-06): its route is marked in modules.ts, so the reader refuses any bearer before this runs. */
export const setRunner = (db: SupabaseClient, a: { agentAccount: string; name: string; profileId: string | null; dailyCapUsd: number;
  monthlyCapUsd: number; providerLimitConfirmed: boolean; actorId: string; requestId: string }) =>
  call<Answer>(db, "set_runner", { p_agent_account: a.agentAccount, p_name: a.name, p_profile: a.profileId, p_daily_cap_usd: a.dailyCapUsd,
    p_monthly_cap_usd: a.monthlyCapUsd, p_provider_limit_confirmed: a.providerLimitConfirmed, p_actor: a.actorId, p_request_id: a.requestId });

export const setRunnerStop = (db: SupabaseClient, a: { runnerId: string; actorId: string; requestId: string }) =>
  call<Answer>(db, "set_runner_stop", { p_runner: a.runnerId, p_actor: a.actorId, p_request_id: a.requestId });

/** An approval (REQ-CH-06), as setRunner. */
export const clearRunnerStop = (db: SupabaseClient, a: { runnerId: string; actorId: string; requestId: string }) =>
  call<Answer>(db, "clear_runner_stop", { p_runner: a.runnerId, p_actor: a.actorId, p_request_id: a.requestId });

export const claimWorkItem = (db: SupabaseClient, a: { actorId: string; requestId: string }) =>
  call<Answer>(db, "claim_work_item", { p_actor: a.actorId, p_request_id: a.requestId });

export const heartbeatRunner = (db: SupabaseClient, a: { actorId: string; requestId: string }) =>
  call<Answer>(db, "heartbeat_runner", { p_actor: a.actorId, p_request_id: a.requestId });

export const reportRunnerSpend = (db: SupabaseClient, a: { usd: number; workItemId: string | null; actorId: string; requestId: string }) =>
  call<Answer>(db, "report_runner_spend", { p_usd: a.usd, p_work_item: a.workItemId, p_actor: a.actorId, p_request_id: a.requestId });

export const workItemsView = (db: SupabaseClient, a: { actorId: string; projectId: string | null }) =>
  call<{ work_items: WorkItem[] }>(db, "work_items_view", { p_actor: a.actorId, p_project: a.projectId });

export const workItemView = (db: SupabaseClient, a: { workItemId: string; actorId: string }) =>
  call<WorkItem | null>(db, "work_item_view", { p_work_item: a.workItemId, p_actor: a.actorId });

export const createWorkItem = (db: SupabaseClient, a: { projectId: string; agentAccount: string; repository: string; baseBranch: string;
  taskRef: string; instructions: string; light: boolean; actorId: string; requestId: string }) =>
  call<Answer>(db, "create_work_item", { p_project: a.projectId, p_agent_account: a.agentAccount, p_repository: a.repository,
    p_base_branch: a.baseBranch, p_task_ref: a.taskRef, p_instructions: a.instructions, p_light: a.light, p_actor: a.actorId,
    p_request_id: a.requestId });

export const stopWorkItem = (db: SupabaseClient, a: { workItemId: string; actorId: string; requestId: string }) =>
  call<Answer>(db, "stop_work_item", { p_work_item: a.workItemId, p_actor: a.actorId, p_request_id: a.requestId });

export const reportWorkItem = (db: SupabaseClient, a: { workItemId: string; state: string; progress: string | null; actorId: string;
  requestId: string }) =>
  call<Answer>(db, "report_work_item", { p_work_item: a.workItemId, p_state: a.state, p_progress: a.progress, p_actor: a.actorId,
    p_request_id: a.requestId });
