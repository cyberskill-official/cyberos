// The words the runner screens show for a runner's state, a work item's state and a runner's refusal (T-RUN01-02; spec REQ-RUN-05,
// REQ-RUN-07, AC-91). agents.ts's declaration keys each list, so a state with no words fails the type check, and
// tests/ui/runners.test.ts compares the keys with agents.ts. The server gives each state (runner_state, work_item_state) and the
// refusal (runner_refusal): this file does not compute them.
import { AGENT_CODES, isAgentCode, RUNNER_SILENT_MINUTES, type RunnerState, type WorkItemState } from "@/domain/agents";

/** Each runner state, in plain words (REQ-RUN-05). runnerStateWordsOf words paused_at_cap by the refusal. */
export const RUNNER_STATE_WORDS = {
  working: "Working",
  paused_at_cap: "Paused: it may not claim work now",
  stopped: "Stopped: its stop switch is set",
  not_heard_from: `Not heard from for ${RUNNER_SILENT_MINUTES} minutes or more`,
} as const satisfies Record<RunnerState, string>;

/** Each work item state, in plain words. A held item whose lease ended is queued again: the server says so. */
export const WORK_ITEM_STATE_WORDS = {
  queued: "Queued",
  claimed: "Claimed by its runner",
  working: "Working",
  waiting_on_request: "Waiting on a request",
  done: "Done",
  stopped: "Stopped",
} as const satisfies Record<WorkItemState, string>;

export const runnerStateWords = (s: string) => (RUNNER_STATE_WORDS as Record<string, string>)[s] ?? s;

/** The refusals that also stop the runner's writes (ADR-019 point 4; runner_write_refusal). A cap not set and a profile not enabled
 *  stop only its claims. */
const WRITE_REFUSALS: readonly string[] = ["agent:runner_stopped", "agent:runner_cap_reached", "agent:runner_budget_reached"];

/** A runner's state in plain words. For paused_at_cap the words follow the server's refusal: a write refusal stops claims and
 *  writes, another refusal stops claims only. */
export function runnerStateWordsOf(r: { state: string; refusal?: string | null }): string {
  if (r.state === "paused_at_cap" && r.refusal && WRITE_REFUSALS.includes(r.refusal)) return "Paused: it may not claim work or write now";
  return runnerStateWords(r.state);
}
export const workItemStateWords = (s: string) => (WORK_ITEM_STATE_WORDS as Record<string, string>)[s] ?? s;

/** The sentence of the runner's refusal (`agent:<code>`), as agents.ts declares it; null when there is none. */
export function refusalWords(refusal: string | null): string | null {
  if (!refusal) return null;
  const code = refusal.startsWith("agent:") ? refusal.slice("agent:".length) : refusal;
  return isAgentCode(code) ? AGENT_CODES[code] : refusal;
}

/** A sum in USD, as the screens show it: two decimals, or "not set". */
export const usd = (v: number | string | null | undefined): string =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? "not set" : `$${Number(v).toFixed(2)}`;
